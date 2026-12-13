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
    for step, answer in (("summary", {}), ("interest", {"fields": ["it"]}), ("draft", {})):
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
