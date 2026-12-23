"""채팅: 방 열기, 웹소켓으로 주고받기, 읽음, 차단, 나가기, 신고. 학생은 모두 가상이다 (tests/fixtures/students.json)."""

import asyncio
import json
import time
from contextlib import contextmanager
from datetime import UTC, datetime, timedelta

import anyio
import fakeredis
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select, update

from app import chat, db
from app import hub as hubs
from app.api import chat as api
from app.hub import Hub, Line
from app.main import app
from app.sessions import RedisSessions, Sessions
from app.store import store
from tests.students import load, sign_in
from tests.test_api import finish_confirmed
from tests.test_seniors import JOB, JUNIOR, SENIOR

ON = {**JOB, "show": {"grades": False, "chat": True}}


@pytest.fixture
def client(monkeypatch):
    store.reset()
    monkeypatch.setattr(api, "message_pace", api.Pace(30, 60))
    return TestClient(app)


class HungUp(Exception):
    """서버가 웹소켓을 닫았다."""


class Screen:
    """웹소켓으로 붙은 화면 하나. 와야 할 것이 5초 안에 오지 않으면 실패한다."""

    def __init__(self, ws):
        self.ws = ws

    def say(self, **frame):
        self.ws.send_json(frame)

    def next(self):
        async def receive():
            with anyio.fail_after(5):
                return await self.ws._send_rx.receive()

        got = self.ws.portal.call(receive)
        if got["type"] == "websocket.close":
            raise HungUp(got["code"])
        return json.loads(got["text"])

    def wait(self, kind):
        """이 종류의 소식이 올 때까지 받는다."""
        while (event := self.next())["type"] != kind:
            pass
        return event

    def send(self, room, text, key="k1"):
        """메시지를 보내고, 그 메시지에 온 답(message나 failed)을 돌려준다."""
        self.say(type="send", room=room, key=key, text=text)
        while key not in ((event := self.next()).get("key"), event.get("message", {}).get("key")):
            pass
        return event


@contextmanager
def connected(client, h):
    with client.websocket_connect("/api/chat/ws") as ws:
        screen = Screen(ws)
        screen.say(type="auth", token=h["X-Student-Id"])
        assert screen.next() == {"type": "ready"}
        yield screen


def publish(client, h, body=ON) -> int:
    """로드맵을 공개하고 그 번호를 돌려준다."""
    assert client.put("/api/seniors/me", headers=h, json=body).status_code == 200
    with store.engine.connect() as conn:
        return conn.execute(select(db.shared_roadmap.c.id)).scalar_one()


def ask(client, h, shared):
    return client.post("/api/chat/rooms", headers=h, json={"shared_id": shared})


@pytest.fixture
def pair(client):
    """로드맵을 공개한 선배와, 그 선배와의 채팅방을 연 후배."""
    senior, junior = finish_confirmed(client, SENIOR), finish_confirmed(client, JUNIOR)
    room = ask(client, junior, publish(client, senior)).json()["id"]
    return senior, junior, room


def rooms(client, h):
    return client.get("/api/chat/rooms", headers=h).json()["items"]


def talk(client, h, room, **params):
    return client.get(f"/api/chat/rooms/{room}", headers=h, params=params)


def texts(client, h, room):
    return [m["text"] for m in talk(client, h, room).json()["messages"]]


def unread(client, h):
    return client.get("/api/chat/me", headers=h).json()["unread"]


def rows(table):
    with store.engine.connect() as conn:
        return [dict(r) for r in conn.execute(select(table)).mappings()]


# ---------- 채팅 받기와 방 열기 ----------
def test_후배_채팅_받기는_처음_공개할_때_켜져_있다(client):
    senior = finish_confirmed(client, SENIOR)

    def shown():
        return client.get("/api/seniors/me", headers=senior).json()["show"]["chat"]

    assert shown() is True
    publish(client, senior, {**ON, "show": {"grades": False, "chat": False}})
    assert shown() is False
    # 채팅이 생기기 전에 공개한 로드맵은 스스로 켤 때까지 꺼져 있다
    with store.engine.begin() as conn:
        conn.execute(update(db.shared_roadmap).values(show={"grades": False}))
    assert shown() is False


def test_채팅은_받기를_켠_선배에게만_걸_수_있다(client):
    senior, junior = finish_confirmed(client, SENIOR), finish_confirmed(client, JUNIOR)
    shared = publish(client, senior, JOB)

    def button(h):
        return client.get(f"/api/seniors/{shared}", headers=h).json()["chat"]

    assert button(junior) is False
    assert ask(client, junior, shared).status_code == 403
    publish(client, senior)
    assert button(junior) is True
    first = ask(client, junior, shared)
    assert first.status_code == 200 and ask(client, junior, shared).json() == first.json()  # 다시 눌러도 같은 방이다
    # 내 로드맵, 없는 로드맵, 비공개로 바꾼 로드맵에는 걸 수 없다
    assert button(senior) is False
    assert ask(client, senior, shared).status_code == 409
    assert ask(client, junior, shared + 1).status_code == 404
    publish(client, senior, {**ON, "public": False})
    assert ask(client, junior, shared).status_code == 404
    assert ask(client, {}, shared).status_code == 401


def test_데모_학생은_실제_학생과_채팅할_수_없다():
    def can(senior, junior):
        return chat.can_start({"student_id": senior, "show": {"chat": True}}, junior)

    assert can("2171001", "2471002") and can("demo1", "demo2")
    assert not can("2171001", "demo1") and not can("demo1", "2471002")
    assert can("mock-01", "demo1") and can("mock-01", "2471002")  # 내 컴퓨터에만 넣는 가상 선배


def test_하루에_새로_열_수_있는_채팅방에는_한도가_있다(client, monkeypatch):
    for no in ("2171001", "2471002", "2671004", "2771003"):
        sign_in(no)
    monkeypatch.setattr(chat, "ROOMS_PER_DAY", 2)
    first = chat.open_room("2171001", "2771003")
    chat.open_room("2471002", "2771003")
    with pytest.raises(chat.TooManyRooms):
        chat.open_room("2671004", "2771003")
    assert chat.open_room("2171001", "2771003") == first  # 있던 방은 언제나 열린다
    with store.engine.begin() as conn:
        conn.execute(update(db.chat_room).values(created_at=datetime.now(UTC) - timedelta(days=2)))
    assert chat.open_room("2671004", "2771003")


def test_앱을_켤_때_웹소켓을_열지_알려_준다(client, monkeypatch):
    senior, junior = finish_confirmed(client, SENIOR), finish_confirmed(client, JUNIOR)

    def me(h):
        return client.get("/api/chat/me", headers=h).json()

    monkeypatch.delenv("CHAT_SOCKET_URL", raising=False)
    assert me(junior) == {"live": False, "socket": None, "unread": 0}
    shared = publish(client, senior)
    monkeypatch.setenv("CHAT_SOCKET_URL", "wss://example.com/api/chat/ws")
    # 후배 채팅을 받는 선배와 채팅방이 있는 학생만 열어 둔다
    assert me(senior) == {"live": True, "socket": "wss://example.com/api/chat/ws", "unread": 0}
    assert me(junior)["live"] is False
    ask(client, junior, shared)
    assert me(junior)["live"] is True


# ---------- 주고받기 ----------
def test_웹소켓으로_주고받는다(client, pair):
    senior, junior, room = pair
    assert rooms(client, senior) == rooms(client, junior) == []  # 아직 아무 말도 없는 방은 목록에 없다

    with connected(client, senior) as s, connected(client, junior) as j:
        sent = j.send(room, "  안녕하세요 \n 질문이 있어요  ")
        assert (sent["message"]["text"], sent["message"]["mine"]) == ("안녕하세요 \n 질문이 있어요", True)
        got = s.wait("message")
        # 보낸 화면이 붙인 이름(key)은 보낸 사람에게만 준다
        assert sent["message"].pop("key") == "k1"
        assert got == {"type": "message", "room": room, "message": {**sent["message"], "mine": False}}
        assert (unread(client, senior), unread(client, junior)) == (1, 0)
        s.send(room, "네, 물어보세요")
        assert j.wait("message")["message"]["text"] == "안녕하세요 \n 질문이 있어요"  # 보낸 화면에도 한 번 더 온다
        assert j.wait("message")["message"]["text"] == "네, 물어보세요"

    [mine], [theirs] = rooms(client, junior), rooms(client, senior)
    assert mine["last"]["text"] == theirs["last"]["text"] == "네, 물어보세요"
    assert (mine["last"]["mine"], mine["unread"]) == (False, 1)
    assert (theirs["last"]["mine"], theirs["unread"]) == (True, 0)  # 답을 보내면 앞의 것은 읽은 것이다
    assert [m.get("key") for m in talk(client, junior, room).json()["messages"]] == ["k1", None]
    assert (
        texts(client, junior, room) == texts(client, senior, room) == ["안녕하세요 \n 질문이 있어요", "네, 물어보세요"]
    )


def test_서로_누구인지는_드러나지_않는다(client, pair):
    senior, junior, room = pair
    with connected(client, senior) as s, connected(client, junior) as j:
        sent = j.send(room, "안녕하세요")
        got = s.wait("message")
    assert talk(client, junior, room).json()["partner"] == {
        "role": "senior",
        "card": {
            "id": 1,
            "cohort": "21학번",
            "result": "취업",
            "job": "앱 개발자",
            "place": "가상회사",
            "tracks": ["웹공학트랙", "빅데이터트랙"],
        },
    }
    assert talk(client, senior, room).json()["partner"] == {
        "role": "junior",
        "cohort": "24학번",
        "tracks": ["모바일소프트웨어트랙", "빅데이터트랙"],
    }
    people = load()
    for h, event, other in ((junior, sent, SENIOR), (senior, got, JUNIOR)):
        shown = json.dumps([event, rooms(client, h), talk(client, h, room).json()], ensure_ascii=False)
        assert other not in shown and people[other].name not in shown


def test_로드맵을_비공개로_바꿔도_하던_대화는_이어진다(client, pair):
    senior, junior, room = pair
    with connected(client, junior) as j:
        j.send(room, "안녕하세요")
        publish(client, senior, {**ON, "public": False})
        assert talk(client, junior, room).json()["partner"] == {"role": "senior", "card": None}
        assert j.send(room, "또 질문이 있어요", key="k2")["type"] == "message"


def test_방만_열어_둔_사이에_선배가_받기를_끄면_첫마디를_보낼_수_없다(client, pair):
    senior, junior, room = pair
    publish(client, senior, JOB)
    with connected(client, junior) as j:
        assert j.send(room, "안녕하세요")["reason"] == api.NOT_ACCEPTING
    assert rows(db.chat_message) == []


def test_같은_메시지를_다시_보내도_한_번만_들어간다(client, pair):
    senior, junior, room = pair
    with connected(client, junior) as j:
        first = j.send(room, "안녕하세요")
    with connected(client, junior) as j, connected(client, senior) as s:  # 답을 받기 전에 끊겨서 다시 보냈다
        assert j.send(room, "안녕하세요") == first
        j.send(room, "둘째", key="k2")
        assert s.wait("message")["message"]["text"] == "둘째"  # 다시 보낸 것은 상대에게 또 가지 않는다
    assert texts(client, senior, room) == ["안녕하세요", "둘째"]


def test_보낼_수_없는_메시지는_까닭을_알려_준다(client, pair, monkeypatch):
    senior, junior, room = pair
    stranger = sign_in("2771003")
    with connected(client, junior) as j:
        assert j.send(room, " \n ")["type"] == "failed"
        assert j.send(room, "가" * 1001)["reason"] == "메시지는 1,000자까지 보낼 수 있어요."
        assert j.send(room + 1, "안녕하세요")["reason"] == api.NO_ROOM
        assert j.send(room, "가" * 999 + "😀\x00")["message"]["text"] == "가" * 999 + "😀"
        # 모양이 틀린 것은 버리고 연결은 그대로 둔다
        j.ws.send_text("{이상한 글")
        j.say(type="send", room=0, key="k", text="a")
        j.say(type="send", room=room, key="x" * 37, text="a")
        j.say(type="read", room=2**31, id=1)
        j.say(type="ping")
        assert j.wait("pong") == {"type": "pong"}
        monkeypatch.setattr(api, "message_pace", api.Pace(1, 60))
        assert j.send(room, "하나", key="k2")["type"] == "message"
        assert "너무 빨리" in j.send(room, "둘", key="k3")["reason"]
    with connected(client, stranger) as x:
        assert x.send(room, "남의 방")["reason"] == api.NO_ROOM
    assert talk(client, stranger, room).status_code == 404
    assert talk(client, junior, 2**31).status_code == 422


def test_지난_메시지는_나눠서_받는다(client, pair):
    senior, junior, room = pair
    for n in range(chat.PAGE + 5):
        chat.send(room, JUNIOR if n % 2 else SENIOR, f"k{n}", str(n))
    last = talk(client, junior, room).json()
    assert [m["text"] for m in last["messages"]] == [str(n) for n in range(5, chat.PAGE + 5)] and last["more"]
    first = talk(client, junior, room, before=last["messages"][0]["id"]).json()
    assert [m["text"] for m in first["messages"]] == ["0", "1", "2", "3", "4"] and not first["more"]


# ---------- 읽음 ----------
def test_읽으면_안_읽은_수가_줄고_다른_기기에도_알린다(client, pair):
    senior, junior, room = pair
    one, two = (chat.send(room, JUNIOR, key, key).message["id"] for key in ("a", "b"))
    assert unread(client, senior) == rooms(client, senior)[0]["unread"] == 2
    with connected(client, senior) as phone, connected(client, senior) as laptop:
        phone.say(type="read", room=room, id=one)
        assert laptop.wait("read") == {"type": "read", "room": room, "id": one}
        assert unread(client, senior) == 1
        phone.say(type="read", room=room, id=two + 100)  # 없는 메시지까지 읽을 수는 없다
        phone.say(type="read", room=room, id=two)
        assert laptop.wait("read")["id"] == two
        phone.say(type="read", room=room, id=one)  # 뒤로 돌아가지 않는다
        phone.say(type="ping")
        phone.wait("pong")
    assert unread(client, senior) == 0
    chat.send(room, JUNIOR, "c", "새 메시지")
    assert unread(client, senior) == 1


def test_안_읽은_수는_방을_모두_합치고_내가_보낸_것은_세지_않는다(client, pair):
    senior, junior, room = pair
    third = sign_in("2671004")  # 아직 트랙을 정하지 않은 2학년
    other = chat.open_room(SENIOR, "2671004")
    chat.send(room, JUNIOR, "a", "하나")
    chat.send(other, "2671004", "a", "둘")
    chat.send(other, "2671004", "b", "셋")
    assert unread(client, senior) == 3 and unread(client, junior) == unread(client, third) == 0
    items = rooms(client, senior)
    assert [(r["last"]["text"], r["unread"]) for r in items] == [("셋", 2), ("하나", 1)]
    assert items[0]["partner"] == {"role": "junior", "cohort": "26학번", "tracks": []}


# ---------- 차단, 나가기, 신고 ----------
def test_차단하면_서로_보낼_수_없고_풀면_다시_보낸다(client, pair):
    senior, junior, room = pair
    with connected(client, senior) as s, connected(client, junior) as j:
        j.send(room, "안녕하세요")

        def block(on):
            r = client.put(f"/api/chat/rooms/{room}/block", headers=senior, json={"on": on})
            assert r.json() == {"blocked": on}
            return s.wait("room"), j.wait("room")

        assert block(True) == ({"type": "room", "room": room}, {"type": "room", "room": room})
        for screen in (s, j):
            assert screen.send(room, "보내지나요", key="k2")["type"] == "failed"
        views = [talk(client, h, room).json() for h in (senior, junior)]
        assert [(v["blocked"], v["closed"]) for v in views] == [(True, False), (False, True)]
        block(False)
        assert j.send(room, "보내지나요", key="k2")["type"] == "message"


def test_나가면_지난_대화가_사라지고_새로_온_것부터_보인다(client, pair):
    senior, junior, room = pair

    def leave(h):
        assert client.post(f"/api/chat/rooms/{room}/leave", headers=h).json() == {"ok": True}

    chat.send(room, JUNIOR, "a", "안녕하세요")
    chat.send(room, SENIOR, "b", "네")
    with connected(client, senior) as s:
        leave(senior)
        assert s.wait("room")["room"] == room
    assert rooms(client, senior) == [] and texts(client, senior, room) == [] and unread(client, senior) == 0
    assert texts(client, junior, room) == ["안녕하세요", "네"]  # 상대에게는 그대로 있다

    chat.send(room, JUNIOR, "c", "계세요?")
    assert texts(client, senior, room) == ["계세요?"] and unread(client, senior) == 1
    leave(senior)
    leave(junior)
    assert rows(db.chat_message) == []  # 둘 다 나가면 남기지 않는다


def test_신고하면_나에게_보이는_대화가_함께_남는다(client, pair):
    senior, junior, room = pair

    def report(h, **body):
        return client.post(f"/api/chat/rooms/{room}/report", headers=h, json={"reason": "욕설 · 비하", **body})

    chat.send(room, JUNIOR, "a", "안녕하세요")
    assert report(junior).status_code == 409  # 상대가 한 말이 없다
    client.post(f"/api/chat/rooms/{room}/leave", headers=junior)
    chat.send(room, SENIOR, "b", "나쁜 말")
    assert report(junior, reason="기타").status_code == 422  # 기타는 까닭을 적어야 한다
    assert report(junior, detail="기분이 나빴어요").status_code == 200
    assert report(junior).status_code == 200  # 그 뒤로 오간 말이 없으면 한 건으로 친다
    [saved] = rows(db.chat_report)
    assert (saved["student_id"], saved["author_id"], saved["reason"]) == (JUNIOR, SENIOR, "욕설 · 비하")
    assert saved["detail"] == "기분이 나빴어요"
    assert saved["snapshot"].startswith("[선배 20") and saved["snapshot"].endswith("] 나쁜 말")
    assert "안녕하세요" not in saved["snapshot"]
    assert report(sign_in("2771003")).status_code == 404


# ---------- 웹소켓 연결 ----------
def test_로그인하지_않으면_웹소켓이_닫힌다(client):
    def hello(**frame):
        with client.websocket_connect("/api/chat/ws") as ws:
            screen = Screen(ws)
            screen.say(**frame)
            with pytest.raises(HungUp) as closed:
                screen.next()
        return closed.value.args[0]

    assert hello(type="auth", token="없는 토큰") == api.LOGGED_OUT
    assert hello(type="ping") == api.BAD_DATA
    with client.websocket_connect("/api/chat/ws") as ws:
        ws.send_bytes(b"\x00")
        with pytest.raises(HungUp):
            Screen(ws).next()


def test_아무_말도_하지_않으면_웹소켓이_닫힌다(client, monkeypatch):
    monkeypatch.setattr(api, "HELLO_SECONDS", 0.05)
    with client.websocket_connect("/api/chat/ws") as ws, pytest.raises(HungUp) as closed:
        Screen(ws).next()
    assert closed.value.args == (api.BUSY,)


def test_로그아웃하면_열어_둔_웹소켓도_닫힌다(client, pair):
    _, junior, room = pair
    with connected(client, junior) as j:
        client.post("/api/auth/logout", headers=junior)
        j.say(type="ping")
        with pytest.raises(HungUp) as closed:
            j.next()
    assert closed.value.args == (api.LOGGED_OUT,)


def test_너무_빨리_보내는_화면은_끊는다(client, pair):
    with connected(client, pair[1]) as j, pytest.raises(HungUp) as closed:
        for _ in range(101):
            j.say(type="ping")
        while True:
            j.next()
    assert closed.value.args == (api.TOO_MUCH,)


def test_화면을_너무_많이_열면_오래된_것부터_끊는다(client, pair, monkeypatch):
    monkeypatch.setattr(hubs, "LINES_PER_STUDENT", 1)
    _, junior, room = pair
    with connected(client, junior) as old, connected(client, junior) as new:
        with pytest.raises(HungUp) as closed:
            old.next()
        assert closed.value.args == (api.TOO_MUCH,)
        assert new.send(room, "안녕하세요")["type"] == "message"


@pytest.mark.parametrize("make", [Sessions, lambda: RedisSessions(fakeredis.FakeRedis(decode_responses=True))])
def test_켜_두기만_한_화면은_로그인_기한을_늘리지_않는다(make):
    sessions = make()
    token = sessions.create(load()[JUNIOR])
    assert sessions.alive(token) and not sessions.alive("없는 토큰")
    if isinstance(sessions, RedisSessions):
        key = RedisSessions.PREFIX + token
        sessions._client.expire(key, 100)
        assert sessions.alive(token) and sessions._client.ttl(key) <= 100
    else:
        student, until = sessions._items[token]
        assert sessions.alive(token) and sessions._items[token] == (student, until)
        sessions._items[token] = (student, datetime.now(UTC) - timedelta(seconds=1))
        assert not sessions.alive(token)


# ---------- 여러 백엔드 사이로 넘기기 ----------
async def _until(line, kind):
    async with asyncio.timeout(5):
        while (event := json.loads(await line.next()))["type"] != kind:
            pass
        return event


def test_다른_백엔드에_붙은_화면에도_소식이_간다():
    server = fakeredis.FakeServer()

    def backend():
        return Hub(fakeredis.FakeRedis(server=server, decode_responses=True))

    async def run():
        here, there = backend(), backend()
        mine, other = Line("나"), Line("남")
        there.join(mine)
        there.join(other)
        here.start()
        there.start()
        try:
            await _until(mine, "sync")  # 듣기 시작하면 그동안 놓친 것이 있을 수 있으니 다시 받으라고 한다
            await _until(other, "sync")
            here.tell("나", {"type": "room", "room": 1})
            assert await _until(mine, "room") == {"type": "room", "room": 1}
            there.leave(mine)
            here.tell("나", {"type": "room", "room": 2})
            here.tell("남", {"type": "room", "room": 3})
            assert await _until(other, "room") == {"type": "room", "room": 3}
            await asyncio.sleep(0.05)
            assert mine._queue.empty()
        finally:
            here.stop()
            there.stop()

    asyncio.run(run())


def test_Redis가_끊기면_같은_백엔드에는_보내고_다시_붙으면_알린다(monkeypatch):
    monkeypatch.setattr(hubs, "QUIET", 0.05)
    server = fakeredis.FakeServer()

    async def run():
        hub, line = Hub(fakeredis.FakeRedis(server=server, decode_responses=True)), Line("나")
        hub.join(line)
        hub.start()
        try:
            await _until(line, "sync")
            server.connected = False
            hub.tell("나", {"type": "room", "room": 1})
            assert await _until(line, "room") == {"type": "room", "room": 1}
            await asyncio.sleep(0.3)
            server.connected = True
            await _until(line, "sync")
            hub.tell("나", {"type": "room", "room": 2})
            assert await _until(line, "room") == {"type": "room", "room": 2}
        finally:
            hub.stop()

    asyncio.run(run())


def test_받지_못하고_쌓이기만_하는_화면은_끊는다(monkeypatch):
    monkeypatch.setattr(hubs, "LINE_MAX", 2)

    async def run():
        hub, line, cuts = Hub(None), Line("나"), []
        line.cut = lambda: cuts.append(time.monotonic())
        hub.join(line)
        for n in range(3):
            assert not cuts
            hub.tell("나", {"type": "room", "room": n})
            await asyncio.sleep(0)
        assert len(cuts) == 1

    asyncio.run(run())


def test_화면이_닫힌_뒤에_온_소식은_버린다():
    lines = []

    async def run():
        lines.append(Line("나"))

    asyncio.run(run())
    hub = Hub(None)
    hub.join(lines[0])
    hub.tell("나", {"type": "sync"})  # 이벤트 루프가 끝났어도 보내는 쪽은 멈추지 않는다
