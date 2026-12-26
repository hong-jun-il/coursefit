"""종정시 계정 로그인 흐름 검사. 종정시에는 가지 않고, 가상 화면으로 만든 학생을 돌려주게 바꿔 둔다."""

from datetime import UTC, datetime, timedelta

import fakeredis
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from app import community, db, nicknames, sessions
from app import jongjeongsi as portal
from app.api import deps, routes
from app.catalog import get_catalog
from app.main import app
from app.sessions import RedisSessions, Sessions
from app.store import store
from tests.test_jongjeongsi import page

NO = "2100000"  # 가상 화면의 학번


def fake_student():
    return portal.build_student(
        NO,
        portal.parse_basic(page(portal.BASIC)),
        portal.parse_grades(page(portal.GRADES)),
        portal.parse_enrolled(page(portal.ENROLLED)),
        portal.parse_points(page(portal.AUDIT)),
        get_catalog(),
    )


@pytest.fixture
def client(monkeypatch):
    store.reset()
    monkeypatch.setattr(routes.sessions, "_tries", {})  # 다른 테스트에서 틀린 횟수를 이어받지 않는다
    calls: list[str] = []

    def authenticate(student_no, password):
        calls.append("authenticate")
        if password != "right":
            raise portal.LoginFailed("틀림")

    def fetch(student_no, password, catalog):
        calls.append("fetch")
        if password != "right":
            raise portal.LoginFailed("틀림")
        return fake_student()

    monkeypatch.setenv("JONGJEONGSI_LOGIN", "on")
    monkeypatch.setattr(portal, "authenticate", authenticate)
    monkeypatch.setattr(portal, "fetch", fetch)
    test_client = TestClient(app)
    test_client.calls = calls
    return test_client


def login(client, password="right", consent=False):
    return client.post("/api/auth/login", json={"student_no": NO, "password": password, "consent": consent})


def test_꺼져_있으면_종정시에_가지_않는다(client, monkeypatch):
    monkeypatch.delenv("JONGJEONGSI_LOGIN")
    assert login(client).status_code == 401
    assert client.calls == []


def test_동의하기_전에는_계정만_확인하고_아무것도_만들지_않는다(client):
    body = login(client).json()
    assert body == {"student": None, "consented": False, "state": None, "session": None}
    assert client.calls == ["authenticate"]
    assert store.get_program(NO) is None
    assert community.profile(NO) is None


def test_동의하면_이수내역을_읽고_세션을_준다(client):
    body = login(client, consent=True).json()
    assert body["consented"] is True and body["student"]["name"] == "김가상"
    h = {"X-Student-Id": body["session"]}
    me = client.get("/api/me", headers=h).json()
    assert me["student"]["name"] == "김가상" and me["consented"] is True
    assert client.post("/api/onboarding/consent", headers=h).status_code == 200
    summary = client.get("/api/onboarding/steps/summary", headers=h)
    assert summary.status_code == 200, summary.text


def test_처음_로그인하면_커뮤니티_닉네임을_지어_준다(client):
    login(client, consent=True)
    first = community.profile(NO)
    assert first is not None and first["nickname"] in nicknames.ALL and first["changed_at"] is None
    # 다시 로그인해도 바꾸지 않는다
    login(client, consent=True)
    assert community.profile(NO) == first


def test_이름과_이수_과목은_DB에_넣지_않는다(client):
    login(client, consent=True)
    with store.engine.connect() as conn:
        row = dict(conn.execute(select(db.student).where(db.student.c.id == NO)).mappings().one())
    assert row.pop("created_at") is not None
    assert row == {
        "id": NO,
        "cohort": 2021,
        "admission_unit_id": "au-eng-컴퓨터공학부",
        "year": 2,
        "program_type": "conv1",
        "track1_id": "eng-4910",
        "track2_id": "eng-4896",
        "program_status": "confirmed",
    }
    tables = {"student", "onboarding", "roadmap", "program", "saved_program", "job_run"}
    # 선배 로드맵(이수 과목을 담는 유일한 표)은 학생이 공개 설정에서 직접 켰을 때만 채워진다
    shared = {"shared_roadmap", "roadmap_save"}
    # 커뮤니티는 학생이 직접 쓴 글과 사진만 담는다
    community = {name for name in db.metadata.tables if name.startswith("community_")}
    # 채팅은 학생이 직접 보낸 메시지만 담는다
    chats = {"chat_room", "chat_message", "chat_report"}
    # 개설 강의는 학생과 상관없는 학교 자료다. 시간표에는 학생이 직접 담은 분반만 들어간다
    lectures = {"lecture", "lecture_unit", "timetable", "timetable_lecture"}
    # 관리자의 계정과, 관리자가 고친 졸업 기준. 학생과 상관없다
    admins = {"admin_account", "admin_session", "admin_attempt", "standard", "standard_log"}
    assert set(db.metadata.tables) == tables | shared | community | chats | lectures | admins
    with store.engine.connect() as conn:
        assert conn.execute(select(db.shared_roadmap)).first() is None
        assert conn.execute(select(db.timetable)).first() is None


def test_학번만으로는_들어올_수_없다(client):
    login(client, consent=True)
    assert client.get("/api/me", headers={"X-Student-Id": NO}).status_code == 401


def test_다음부터는_동의를_다시_묻지_않는다(client):
    login(client, consent=True)
    again = login(client).json()
    assert again["consented"] is True and again["session"]
    assert client.calls == ["fetch", "fetch"]


def test_로그아웃하면_세션을_지운다(client):
    h = {"X-Student-Id": login(client, consent=True).json()["session"]}
    assert client.post("/api/auth/logout", headers=h).json() == {"ok": True}
    assert client.get("/api/me", headers=h).status_code == 401


def test_비밀번호가_틀리면_401이고_종정시가_안_되면_502다(client, monkeypatch):
    assert login(client, password="wrong").status_code == 401
    assert login(client, password="wrong", consent=True).status_code == 401

    def down(student_no, password):
        raise portal.PortalError("연결 안 됨")

    monkeypatch.setattr(portal, "authenticate", down)
    assert login(client).status_code == 502


def test_가상_학생의_학번과_옛_비밀번호로는_들어올_수_없다(client):
    r = client.post("/api/auth/login", json={"student_no": "2171001", "password": "coursefit-dev"})
    assert r.status_code == 401 and store.get_program("2171001") is None


def test_세션은_쓸_때마다_늘어나고_기한이_지나면_사라진다():
    box = Sessions(ttl=timedelta(days=7))
    start = datetime(2026, 12, 1, tzinfo=UTC)
    token = box.create(fake_student(), now=start)
    assert box.get(token, now=start + timedelta(days=6)) is not None
    assert box.get(token, now=start + timedelta(days=12)) is not None  # 6일째에 써서 13일째까지 산다
    assert box.get(token, now=start + timedelta(days=20)) is None


# ---------- Redis에 둘 때 ----------
WEEK = 7 * 24 * 3600


def test_설정이_없으면_메모리에_두고_있으면_Redis에_둔다(monkeypatch):
    assert isinstance(sessions.build(), Sessions)
    monkeypatch.setenv("REDIS_PASSWORD", "pw")
    assert isinstance(sessions.build(), RedisSessions)
    monkeypatch.setenv("REDIS_PASSWORD", "")
    monkeypatch.setenv("REDIS_URL", "redis://:pw@redis:6379/0")
    assert isinstance(sessions.build(), RedisSessions)


def test_Redis_세션은_백엔드가_다시_떠도_남고_쓸_때마다_기한이_늘어난다():
    server = fakeredis.FakeRedis(decode_responses=True)
    token = RedisSessions(server).create(fake_student())
    key = RedisSessions.PREFIX + token
    assert WEEK - 5 <= server.ttl(key) <= WEEK
    server.expire(key, 60)  # 기한이 거의 다 됐다

    again = RedisSessions(server)  # 백엔드가 다시 떴다
    assert again.get(token) == fake_student()
    assert WEEK - 5 <= server.ttl(key) <= WEEK
    assert again.get("없는 토큰") is None

    again.drop(token)
    assert again.get(token) is None and server.keys("*") == []


def test_Redis에_넣어_둔_것을_읽을_수_없으면_지우고_없는_것으로_본다():
    server = fakeredis.FakeRedis(decode_responses=True)
    server.set(RedisSessions.PREFIX + "old", '{"모양이": "다르다"}')
    assert RedisSessions(server).get("old") is None
    assert server.keys("*") == []


def test_Redis에_닿지_못하면_로그인이_풀린_것으로_보지_않고_503을_준다(client, monkeypatch):
    monkeypatch.setenv("REDIS_URL", "redis://127.0.0.1:1/0")  # 아무도 듣지 않는 포트
    down = sessions.build()
    monkeypatch.setattr(deps, "sessions", down)
    monkeypatch.setattr(routes, "sessions", down)
    assert client.get("/api/me", headers={"X-Student-Id": "any-token"}).status_code == 503
    assert login(client, consent=True).status_code == 503


def test_Redis로_바꿔도_로그인_흐름은_같다(client, monkeypatch):
    box = RedisSessions(fakeredis.FakeRedis(decode_responses=True))
    monkeypatch.setattr(deps, "sessions", box)
    monkeypatch.setattr(routes, "sessions", box)
    h = {"X-Student-Id": login(client, consent=True).json()["session"]}
    assert client.get("/api/me", headers=h).json()["student"]["name"] == "김가상"
    assert client.post("/api/auth/logout", headers=h).json() == {"ok": True}
    assert client.get("/api/me", headers=h).status_code == 401


# ---------- 여러 번 틀릴 때 ----------
@pytest.fixture(params=["메모리", "Redis"])
def box(request, monkeypatch):
    """로그인 횟수를 두는 두 곳에서 똑같이 도는지 본다."""
    made = Sessions() if request.param == "메모리" else RedisSessions(fakeredis.FakeRedis(decode_responses=True))
    monkeypatch.setattr(deps, "sessions", made)
    monkeypatch.setattr(routes, "sessions", made)
    return made


def test_다섯_번_틀리면_맞는_비밀번호도_종정시에_묻지_않는다(client, box):
    assert [login(client, "wrong").status_code for _ in range(5)] == [401] * 5
    client.calls.clear()
    locked = login(client)
    assert locked.status_code == 429 and "10분" in locked.json()["detail"]
    assert login(client, consent=True).status_code == 429
    assert client.calls == []
    # 다른 학번은 막히지 않는다
    other = client.post("/api/auth/login", json={"student_no": "2100001", "password": "wrong"})
    assert other.status_code == 401


def test_로그인에_성공하면_틀린_횟수를_지운다(client, box):
    for _ in range(3):
        assert [login(client, "wrong").status_code for _ in range(4)] == [401] * 4
        assert login(client).status_code == 200


def test_종정시가_답하지_않은_것은_틀린_횟수로_세지_않는다(client, box, monkeypatch):
    def down(*_):
        raise portal.PortalError("연결 안 됨")

    with monkeypatch.context() as m:
        m.setattr(portal, "authenticate", down)
        assert [login(client).status_code for _ in range(8)] == [502] * 8
    assert login(client).status_code == 200


def test_막힌_뒤에_더_시도해도_막힌_시간이_늘어나지_않는다():
    memory, start = Sessions(), datetime(2026, 12, 1, tzinfo=UTC)
    assert all(memory.try_login(NO, now=start) for _ in range(5))
    assert not memory.try_login(NO, now=start + timedelta(minutes=9))
    assert memory.try_login(NO, now=start + timedelta(minutes=10))

    server = fakeredis.FakeRedis(decode_responses=True)
    box = RedisSessions(server)
    assert all(box.try_login(NO) for _ in range(5))
    key = RedisSessions.TRIES + NO
    assert 590 <= server.ttl(key) <= 600
    server.expire(key, 60)
    assert not box.try_login(NO) and server.ttl(key) <= 60
    box.forget_tries(NO)
    box.undo_try(NO)  # 세던 것이 사라진 뒤에 빼도 기한 없이 남지 않는다
    assert 0 < server.ttl(key) <= 600
