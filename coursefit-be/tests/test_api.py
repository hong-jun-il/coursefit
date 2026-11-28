"""갈래마다 온보딩을 끝까지 진행해 본다."""

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.store import store


@pytest.fixture
def client():
    store.reset()
    return TestClient(app)


def login(client, no):
    r = client.post("/api/auth/login", json={"student_no": no, "consent": True})
    assert r.status_code == 200, r.text
    return {"X-Student-Id": no}, r.json()["state"]


def step(client, h, name, body=None):
    assert client.get(f"/api/onboarding/steps/{name}", headers=h).status_code == 200
    r = client.post(f"/api/onboarding/steps/{name}", headers=h, json=body or {})
    assert r.status_code == 200, r.text
    return r.json()


def take_test(client, h, values):
    for no in range(1, 13):
        r = client.post("/api/onboarding/test/answers", headers=h, json={"no": no, "value": values.get(no, 0)})
    return r.json()["result"]


def test_동의_없이는_불러오지_않는다(client):
    assert client.post("/api/auth/login", json={"student_no": "2171001"}).status_code == 400
    assert client.post("/api/auth/login", json={"student_no": "9999999", "consent": True}).status_code == 404
    assert client.get("/api/onboarding/state", headers={"X-Student-Id": "2171001"}).status_code == 403


def test_트랙_확정_갈래(client):
    h, state = login(client, "2471002")
    assert state["branch"] == "confirmed" and state["current"] == "summary"
    step(client, h, "summary")
    state = step(client, h, "interest", {"fields": ["it"]})
    assert [s["id"] for s in state["steps"]] == ["summary", "interest", "draft"]
    view = client.get("/api/onboarding/steps/draft", headers=h).json()
    assert view["basis"] == ["IT·개발"] and view["plan"]["graduation"]["year"] == 2028
    assert step(client, h, "draft")["completed"]


def test_아직_모르겠어요를_고르면_테스트가_끼어든다(client):
    h, _ = login(client, "2171001")
    step(client, h, "summary")
    state = step(client, h, "interest", {"unknown": True})
    assert state["current"] == "test"
    take_test(client, h, {1: 2, 7: 2, 2: 2, 8: 1})
    assert client.get("/api/onboarding/state", headers=h).json()["current"] == "draft"


def test_새내기_갈래(client):
    h, state = login(client, "2771003")
    assert state["branch"] == "freshman"
    assert step(client, h, "rules", {"way": "test"})["current"] == "test"
    result = take_test(client, h, {5: 2, 11: 2, 2: 2, 8: 1})
    assert [t["code"] for t in result["top"]] == ["E", "I"]
    view = client.get("/api/onboarding/steps/track1", headers=h).json()
    assert view["scope"] == "사회과학부 11개 트랙" and len(view["candidates"]) == 3
    step(client, h, "track1", {"unit_id": "sclscn-5330"})
    t2 = client.get("/api/onboarding/steps/track2", headers=h).json()
    picks = [u["id"] for u in t2["groups"]["mix"][:2]]
    step(client, h, "track2", {"unit_ids": picks})
    combos = client.get("/api/onboarding/steps/picks", headers=h).json()["combos"]
    assert [c["label"] for c in combos] == ["A안", "B안"] and combos[0]["career"] == "패션 기업 마케터"
    assert step(client, h, "picks")["completed"]
    assert len(client.get("/api/me", headers=h).json()["roadmaps"]) == 2


def test_1트랙은_소속_학부_안에서만(client):
    h, _ = login(client, "2771003")
    step(client, h, "rules", {"way": "browse"})
    r = client.post("/api/onboarding/steps/track1", headers=h, json={"unit_id": "eng-4889"})
    assert r.status_code == 422


def test_1학년_수료_갈래(client):
    h, state = login(client, "2671004")
    assert state["branch"] == "first_year_done"
    step(client, h, "analysis")
    view = client.get("/api/onboarding/steps/track1", headers=h).json()
    assert view["mode"] == "grades" and view["candidates"][0]["name"] == "모바일소프트웨어트랙"
    step(client, h, "track1", {"unit_id": "eng-4889"})
    step(client, h, "track2", {"unit_ids": ["eng-4896"]})
    plan = client.get("/api/onboarding/steps/draft", headers=h).json()["plan"]
    assert plan["terms"][0]["label"] == "2학년 1학기" and plan["terms"][-1]["label"] == "4학년 2학기"
    assert step(client, h, "draft")["completed"]


def test_상상력인재학부는_전체_학부에서_고른다(client):
    h, state = login(client, "2771005")
    assert state["branch"] == "undeclared"
    step(client, h, "rules", {"way": "browse"})
    view = client.get("/api/onboarding/steps/track1", headers=h).json()
    assert view["scope"] == "학교 전체 학부" and len({c["division"] for c in view["candidates"]}) > 5


def test_학과_전공_소속은_하나만_할_수_있다(client):
    h, state = login(client, "2771006")
    assert state["branch"] == "dept_major"
    state = step(client, h, "rules", {"single": True})
    assert [s["id"] for s in state["steps"]] == ["rules", "draft"]
    view = client.get("/api/onboarding/steps/draft", headers=h).json()
    assert view["check"]["program"]["label"] == "심화전공"
    assert view["check"]["tracks"][0]["subtotal"]["required"] == 78
