"""데모 로그인: 종정시 계정 없이 가상 학생으로 둘러본다. 데모 학생이 남긴 것은 데모 학생에게만 보인다."""

from datetime import UTC, datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select, update

from app import community, db
from app.main import app
from app.sessions import sessions
from app.store import store
from tests.test_api import finish_confirmed
from tests.test_community import MOBILE, SENIOR, WRITER, comment, detail, sign_in, write
from tests.test_seniors import _publish as publish
from tests.test_timetable import find, open_lectures, section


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


# ---------- 실제 학생과 나누기 ----------
# WRITER는 데모 "third"와 트랙이 같은 실제 학생이다 (모바일소프트웨어 × 빅데이터)
def enter(client, persona="third"):
    return {"X-Student-Id": demo(client, persona)["session"]}


def visit(client):
    """온보딩까지 마친 데모 학생."""
    h = enter(client)
    for step in ("summary", "draft"):
        assert client.post(f"/api/onboarding/steps/{step}", headers=h, json={}).status_code == 200
    return h


def like(client, h, path):
    return client.put(f"/api/community/{path}/like", headers=h, json={"on": True})


def test_데모_학생의_글은_데모_학생에게만_보인다(client):
    real, me, other = sign_in(WRITER), enter(client), enter(client)
    write(client, real, title="실제 글")
    post = write(client, me, title="데모 글").json()["id"]

    def titles(who, query=""):
        return [p["title"] for p in client.get(f"/api/community/posts{query}", headers=who).json()["items"]]

    assert titles(real) == titles(real, f"?track={MOBILE}") == ["실제 글"]
    assert titles(me) == titles(other) == ["데모 글", "실제 글"]
    assert detail(client, other, post)["title"] == "데모 글"
    assert client.get(f"/api/community/posts/{post}", headers=real).status_code == 404
    assert comment(client, real, post).status_code == 404
    assert like(client, real, f"posts/{post}").status_code == 404


def test_데모_학생의_댓글과_좋아요는_실제_학생에게_보이지_않는다(client):
    real, other, me = sign_in(WRITER), sign_in(SENIOR), enter(client)
    post = write(client, real).json()["id"]
    first = comment(client, real, post, "실제 댓글").json()["id"]
    theirs = comment(client, me, post, "데모 댓글").json()["id"]
    comment(client, me, post, "데모 답글", parent_id=first)
    for path in (f"posts/{post}", f"comments/{first}"):
        assert like(client, me, path).json() == {"liked": True, "likes": 1}

    def seen(who):
        view = detail(client, who, post)
        [card] = client.get(f"/api/community/posts?track={MOBILE}", headers=who).json()["items"]
        assert (card["comments"], card["likes"]) == (view["comments"], view["likes"])
        thread = [(c["body"], c["likes"], [r["body"] for r in c["replies"]]) for c in view["thread"]]
        return view["comments"], view["likes"], thread

    # 내 글에 새 댓글이 달렸다는 표시도 켜지지 않는다
    assert [p["new"] for p in client.get("/api/community/mine", headers=real).json()["items"]] == [False]
    assert seen(other) == (1, 0, [("실제 댓글", 0, [])])
    assert seen(me) == (3, 1, [("실제 댓글", 1, ["데모 답글"]), ("데모 댓글", 0, [])])
    assert comment(client, other, post, "답글", parent_id=theirs).status_code == 404
    assert like(client, other, f"comments/{theirs}").status_code == 404
    # 눌렀을 때 돌려주는 수도 같다
    for path in (f"posts/{post}", f"comments/{first}"):
        assert like(client, other, path).json() == {"liked": True, "likes": 1}


def test_나누기_전에_주고받은_댓글은_답글이_있을_때만_자리를_남긴다(client):
    real, me = sign_in(WRITER), enter(client)
    post = write(client, real).json()["id"]
    theirs = comment(client, me, post, "데모 댓글").json()["id"]
    community.add_comment(WRITER, post, theirs, "전에 단 답글")
    [place] = detail(client, real, post)["thread"]
    assert (place["deleted"], place["body"], place["nickname"], place["author"]) == (True, "", None, None)
    assert [r["body"] for r in place["replies"]] == ["전에 단 답글"]
    # 실제 학생이 지운 댓글에 데모 답글만 남았으면 자리도 보이지 않는다
    mine = comment(client, real, post, "지울 댓글").json()["id"]
    comment(client, me, post, "데모 답글", parent_id=mine)
    client.post(f"/api/community/comments/{mine}/remove", headers=real)
    assert [c["id"] for c in detail(client, real, post)["thread"]] == [theirs]
    assert [c["id"] for c in detail(client, me, post)["thread"]] == [theirs, mine]


def test_데모_학생의_좋아요로는_인기글이_되지_않는다(client, monkeypatch):
    real, visitors = sign_in(WRITER), [enter(client) for _ in range(community.POPULAR_LIKES)]
    post = write(client, real).json()["id"]
    for h in visitors:
        like(client, h, f"posts/{post}")
    tomorrow = datetime.now(UTC) + timedelta(days=1)
    monkeypatch.setattr(community, "_now", lambda: tomorrow)

    def popular(who):
        listed = [p["id"] for p in client.get("/api/community/posts", headers=who).json()["popular"]]
        assert detail(client, who, post)["popular"] == (post in listed)
        return listed

    assert popular(real) == [] and popular(visitors[0]) == [post]


def ranking(client, h):
    return client.get("/api/seniors/ranking?scope=all", headers=h).json()


def test_데모_학생이_공개한_로드맵은_데모_학생에게만_보인다(client):
    real, me, other = finish_confirmed(client, WRITER), visit(client), visit(client)
    publish(client, me)
    [shared] = [item["id"] for item in ranking(client, other)["items"]]

    def counts(who):
        found = [client.get(f"/api/seniors/{path}", headers=who).json() for path in ("term", "careers")]
        return [len(ranking(client, who)["items"]), *(view["count"] for view in found)]

    assert counts(real) == [0, 0, 0] and counts(other) == [1, 1, 1]
    copy = {"name": "선배 로드맵", "source": "senior", "shared_id": shared}
    for who, status in ((real, 404), (other, 200)):
        assert client.get(f"/api/seniors/{shared}", headers=who).status_code == status
        assert client.put(f"/api/seniors/{shared}/saved", headers=who, json={"on": True}).status_code == status
        assert client.post("/api/roadmaps", headers=who, json=copy).status_code == status
    # 나누기 전에 저장해 둔 것도 저장함에서 빠진다
    store.set_roadmap_saved(WRITER, shared, True)
    assert client.get("/api/seniors/saved", headers=real).json()["items"] == []


def test_데모_학생의_저장은_실제_학생의_순위에_세지_않는다(client):
    senior, junior, me = finish_confirmed(client, SENIOR), finish_confirmed(client, WRITER), visit(client)
    publish(client, senior)
    [item] = ranking(client, me)["items"]

    def save(who):
        return client.put(f"/api/seniors/{item['id']}/saved", headers=who, json={"on": True}).json()

    def seen(who):
        view = ranking(client, who)
        count = client.get(f"/api/seniors/{item['id']}", headers=who).json()["saved_count"]
        return view["ranked"], view["items"][0]["saves"], count

    assert save(me) == {"saved": True, "saved_count": 1}
    assert seen(junior) == seen(senior) == (False, 0, 0) and seen(me) == (True, 1, 1)
    assert save(junior) == {"saved": True, "saved_count": 1}


def test_데모_학생이_담은_강의는_담은_사람_수에_세지_않는다(client):
    real, me = finish_confirmed(client, WRITER), visit(client)
    open_lectures()
    lecture = section(find(client, me, term="2026-2"), "M1", "A")["id"]
    body = {"term": "2026-2", "lecture_id": lecture}
    assert client.post("/api/timetable/sections", headers=me, json=body).status_code == 200
    picked = [section(find(client, who, term="2026-2"), "M1", "A")["picked"] for who in (real, me)]
    assert picked == [0, 1]


# ---------- 오래된 데모 학생 지우기 ----------
def demo_students():
    with store.engine.connect() as conn:
        return set(conn.execute(select(db.student.c.id).where(db.student.c.id.startswith("demo"))).scalars())


def status(client, h):
    return client.get("/api/me", headers=h).status_code


def test_데모_학생은_최근에_들어온_수만큼만_둔다(client, monkeypatch):
    monkeypatch.setattr("app.demo.KEEP", 3)
    real = sign_in(WRITER)
    visits = [enter(client, "freshman_major") for _ in range(5)]
    assert [status(client, h) for h in visits] == [401, 401, 200, 200, 200]
    assert len(demo_students()) == 3 and status(client, real) == 200
    # 로그인 정보까지 지워야 Redis가 차지 않는다
    assert [sessions.get(h["X-Student-Id"]) is None for h in visits] == [True, True, False, False, False]


def test_일주일이_지난_데모_학생을_글과_함께_지운다(client):
    old, real = enter(client), sign_in(WRITER)
    write(client, old, title="데모 글")
    write(client, real, title="실제 글")
    with store.engine.begin() as conn:
        long_ago = datetime.now(UTC) - timedelta(days=7, minutes=1)
        conn.execute(update(db.student).values(created_at=long_ago))  # 실제 학생도 오래전에 들어왔다
    new = enter(client)
    assert [status(client, h) for h in (old, real, new)] == [401, 200, 200]
    assert len(demo_students()) == 1
    assert [p["title"] for p in client.get("/api/community/posts", headers=new).json()["items"]] == ["실제 글"]


def test_밀린_데모_학생은_나누어_지운다(client, monkeypatch):
    monkeypatch.setattr("app.demo.SWEEP", 2)
    visits = [enter(client, "freshman_major") for _ in range(3)]
    monkeypatch.setattr("app.demo.KEEP", 1)
    enter(client, "freshman_major")
    assert [status(client, h) for h in visits] == [401, 401, 200]  # 오래된 학생부터
    enter(client, "freshman_major")
    assert len(demo_students()) == 1


def test_DEMO_KEEP_환경_변수로_보관할_데모_학생_수를_바꾼다(client, monkeypatch):
    monkeypatch.setenv("DEMO_KEEP", "2")
    visits = [enter(client, "freshman_major") for _ in range(4)]
    assert [status(client, h) for h in visits] == [401, 401, 200, 200]
    assert len(demo_students()) == 2
