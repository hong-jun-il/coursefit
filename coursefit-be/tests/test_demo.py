"""데모 로그인: 종정시 계정 없이 가상 학생으로 둘러본다."""

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.store import store


@pytest.fixture
def client(monkeypatch):
    store.reset()
    monkeypatch.setenv("DEMO_LOGIN", "on")
    return TestClient(app)


def demo(client, persona):
    r = client.post("/api/auth/demo", json={"persona": persona})
    assert r.status_code == 200, r.text
    return r.json()


def test_데모는_켰을_때만_열린다(client, monkeypatch):
    assert client.get("/api/auth/demo").json() == {"enabled": True}
    monkeypatch.delenv("DEMO_LOGIN")
    assert client.get("/api/auth/demo").json() == {"enabled": False}
    assert client.post("/api/auth/demo", json={"persona": "first"}).status_code == 404


def test_3학년_데모도_온보딩부터_시작하고_마치면_홈을_본다(client):
    body = demo(client, "third")
    assert not body["state"]["completed"] and body["state"]["current"] == "summary"
    h = {"X-Student-Id": body["session"]}
    assert client.get("/api/home", headers=h).status_code == 409
    for step, answer in (("summary", {}), ("draft", {})):
        assert client.get(f"/api/onboarding/steps/{step}", headers=h).status_code == 200
        r = client.post(f"/api/onboarding/steps/{step}", headers=h, json=answer)
        assert r.status_code == 200, r.text
    assert r.json()["completed"]
    assert client.get("/api/home", headers=h).status_code == 200


def test_1학년_데모는_온보딩부터_시작한다(client):
    body = demo(client, "first")
    assert not body["state"]["completed"] and body["state"]["current"]
    h = {"X-Student-Id": body["session"]}
    assert client.get(f"/api/onboarding/steps/{body['state']['current']}", headers=h).status_code == 200


def test_데모는_누를_때마다_다른_학생이다(client):
    a, b = demo(client, "third"), demo(client, "third")
    me_a = client.get("/api/me", headers={"X-Student-Id": a["session"]}).json()
    me_b = client.get("/api/me", headers={"X-Student-Id": b["session"]}).json()
    assert me_a["student"]["id"] != me_b["student"]["id"]
    assert me_a["student"]["id"].startswith("demo")


@pytest.mark.parametrize(
    ("persona", "branch", "first_step"),
    [
        ("freshman_social", "freshman", "rules"),
        ("freshman_open", "undeclared", "rules"),
        ("freshman_major", "dept_major", "rules"),
        ("first_design", "first_year_done", "analysis"),
        ("third_social", "confirmed", "summary"),
    ],
)
def test_학부와_갈래가_다른_데모_학생으로_들어간다(client, persona, branch, first_step):
    body = demo(client, persona)
    assert (body["state"]["branch"], body["state"]["current"]) == (branch, first_step)
    h = {"X-Student-Id": body["session"]}
    assert client.get(f"/api/onboarding/steps/{first_step}", headers=h).status_code == 200


def test_다른_단과대_트랙을_함께_듣는_3학년_데모도_홈까지_간다(client):
    body = demo(client, "third_social")
    h = {"X-Student-Id": body["session"]}
    summary = client.get("/api/onboarding/steps/summary", headers=h).json()
    assert [t["name"] for t in summary["check"]["tracks"]] == ["기업경영트랙", "패션마케팅트랙"]
    assert all(t["subtotal"]["earned"] > 0 for t in summary["check"]["tracks"])
    for step in ("summary", "draft"):
        assert client.post(f"/api/onboarding/steps/{step}", headers=h, json={}).status_code == 200
    assert client.get("/api/home", headers=h).status_code == 200


def test_1학년을_마친_디자인_데모는_들은_과목으로_트랙을_추천받는다(client):
    body = demo(client, "first_design")
    h = {"X-Student-Id": body["session"]}
    client.post("/api/onboarding/steps/analysis", headers=h, json={})
    view = client.get("/api/onboarding/steps/track1", headers=h).json()
    assert view["mode"] == "grades" and len(view["candidates"]) > 0
