"""탈퇴: 학생의 데이터가 어디에도 남지 않고, 다른 학생의 것은 그대로다. 학생은 모두 가상이다."""

from datetime import UTC, datetime

import fakeredis
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import cast, func, insert, select
from sqlalchemy.types import Text

from app import chat, clean_photos, community, db
from app.demo import new_student
from app.main import app
from app.photos import PhotosUnavailable, photos
from app.sessions import RedisSessions
from app.store import store
from app.withdraw import GONE
from tests.students import load
from tests.test_chat import connected
from tests.test_community import SENIOR, WRITER, comment, detail, picture, sign_in, upload, write

SENIOR_TRACK = load()[SENIOR].program.track1


@pytest.fixture
def client():
    store.reset()
    return TestClient(app)


def leave(client, h):
    return client.post("/api/me/remove", headers=h)


def traces(student_id: str) -> list[str]:
    """학번이 들어 있는 칸. 모든 테이블의 모든 칸을 글자로 바꿔 찾는다."""
    found = []
    with store.engine.connect() as conn:
        for table in db.metadata.sorted_tables:
            for column in table.columns:
                hit = cast(column, Text).contains(student_id)
                if conn.execute(select(func.count()).select_from(table).where(hit)).scalar_one():
                    found.append(f"{table.name}.{column.name}")
    return found


def count(table) -> int:
    with store.engine.connect() as conn:
        return conn.execute(select(func.count()).select_from(table)).scalar_one()


def test_탈퇴하면_학번이_어느_테이블에도_남지_않는다(client):
    me, other = sign_in(WRITER), sign_in(SENIOR)
    photo = upload(client, me).json()["id"]
    unused = upload(client, me).json()["id"]
    client.post("/api/community/avatar", headers=me, content=picture(size=(300, 300)))
    avatar = community.profile(WRITER)["avatar"]
    post = write(client, me, photo_ids=[photo]).json()["id"]
    client.put(f"/api/community/posts/{post}/like", headers=other, json={"on": True})
    for who in (me, other):
        client.put(f"/api/community/posts/{post}/bookmark", headers=who, json={"on": True})
    report = {"kind": "post", "target_id": post, "reason": "기타", "detail": "까닭", "snapshot": "내용"}
    with store.engine.begin() as conn:
        now = datetime.now(UTC)
        conn.execute(insert(db.community_report).values(student_id=SENIOR, author_id=WRITER, created_at=now, **report))
        conn.execute(insert(db.timetable).values(student_id=WRITER, term="2026-2", updated_at=now))
    # 선배와 나눈 채팅, 후배에게서 온 채팅, 서로 한 신고
    for senior, junior in ((SENIOR, WRITER), (WRITER, SENIOR)):
        room = chat.open_room(senior, junior)
        chat.send(room, senior, "a", "안녕하세요")
        chat.send(room, junior, "a", "네")
        chat.report(room, SENIOR, "기타", "까닭")
        chat.report(room, WRITER, "기타", "까닭")
    assert len(traces(WRITER)) > 5

    assert leave(client, me).json() == {"ok": True}

    assert traces(WRITER) == []
    assert [photos.get(name) for name in (photo, unused, avatar)] == [None, None, None]
    assert count(db.community_photo) == count(db.community_post_bookmark) == 0
    with store.engine.connect() as conn:
        row = conn.execute(select(db.community_report)).mappings().one()
        chats = conn.execute(select(db.chat_report)).mappings().all()
    # 신고는 사유와 때만 남고, 내가 한 신고와 채팅방은 지워진다
    assert len(chats) == 2 and count(db.chat_room) == count(db.chat_message) == 0
    for left in (row, *chats):
        assert (left["author_id"], left["snapshot"], left["detail"], left["reason"]) == (GONE, "", None, "기타")
    assert store.get_program(SENIOR) is not None


def test_탈퇴하면_상대가_보던_채팅방도_사라진다(client):
    me, other = sign_in(WRITER), sign_in(SENIOR)
    room = chat.open_room(SENIOR, WRITER)
    chat.send(room, SENIOR, "a", "안녕하세요")
    with connected(client, other) as screen:
        leave(client, me)
        assert screen.wait("room") == {"type": "room", "room": room}
    assert client.get("/api/chat/rooms", headers=other).json() == {"items": []}
    assert client.get(f"/api/chat/rooms/{room}", headers=other).status_code == 404


def test_다른_학생의_답글은_남고_내_댓글은_자리만_남는다(client):
    me, other = sign_in(WRITER), sign_in(SENIOR)
    post = write(client, other, track_id=SENIOR_TRACK).json()["id"]
    comment(client, me, post, "답글이 달린 댓글")
    comment(client, me, post, "답글이 없는 댓글")
    first = detail(client, other, post)["thread"][0]["id"]
    comment(client, other, post, "남의 답글", parent_id=first)
    comment(client, me, post, "내 답글", parent_id=first)

    leave(client, me)

    left = detail(client, other, post)["thread"]
    assert [(c["deleted"], c["body"], c["nickname"], c["author"]) for c in left] == [(True, "", None, None)]
    assert [r["body"] for r in left[0]["replies"]] == ["남의 답글"]
    assert traces(WRITER) == []


def test_내_답글만_남아_있던_지운_댓글의_자리도_함께_지운다(client):
    me, other = sign_in(WRITER), sign_in(SENIOR)
    post = write(client, other, track_id=SENIOR_TRACK).json()["id"]
    comment(client, other, post, "지울 댓글")
    first = detail(client, other, post)["thread"][0]["id"]
    comment(client, me, post, "내 답글", parent_id=first)
    community.delete_comment(community.comment(SENIOR, first))
    assert len(detail(client, other, post)["thread"]) == 1

    leave(client, me)

    assert detail(client, other, post)["thread"] == []


def test_다른_기기의_로그인도_풀리고_다시_로그인하면_처음부터_시작한다(client):
    phone, laptop, other = sign_in(WRITER), sign_in(WRITER), sign_in(SENIOR)

    leave(client, phone)

    assert client.get("/api/me", headers=phone).status_code == 401
    assert client.get("/api/me", headers=laptop).status_code == 401
    assert client.get("/api/me", headers=other).status_code == 200
    again = sign_in(WRITER)
    assert client.get("/api/me", headers=laptop).status_code == 401
    assert client.get("/api/me", headers=again).json()["consented"] is False
    assert leave(client, {}).status_code == 401


def test_사진_파일을_지우지_못하면_보이지_않게_하고_정리_작업이_다시_지운다(client, monkeypatch):
    me, other = sign_in(WRITER), sign_in(SENIOR)
    photo = upload(client, me).json()["id"]
    write(client, me, photo_ids=[photo])
    client.post("/api/community/avatar", headers=me, content=picture(size=(300, 300)))
    avatar = community.profile(WRITER)["avatar"]

    def fail(_: str) -> None:
        raise PhotosUnavailable

    with monkeypatch.context() as broken:
        broken.setattr(photos, "delete", fail)
        assert leave(client, me).status_code == 200
    assert traces(WRITER) == [] and photos.get(photo) is not None
    assert client.get(f"/api/community/photos/{photo}.webp", headers=other).status_code == 404
    assert client.get(f"/api/community/avatars/{avatar}.webp", headers=other).status_code == 404

    monkeypatch.setattr(community, "UNUSED_KEEP", community.UNUSED_KEEP * 0)
    assert clean_photos.remove(community.take_unused_photos()) == 2
    assert photos.get(photo) is None and photos.get(avatar) is None


def test_Redis에서도_그_학생의_세션만_모두_지운다():
    box = RedisSessions(fakeredis.FakeRedis(decode_responses=True))
    students = load()
    mine = [box.create(students[WRITER]), box.create(students[WRITER])]
    other = box.create(students[SENIOR])
    demos = [new_student("first"), new_student("first")]
    visits = [box.create(student) for student in demos]
    box.drop_student(WRITER)
    assert [box.get(token) for token in mine] == [None, None]
    assert box.get(other) is not None
    box.drop_student(demos[0].id)
    assert [box.get(token) for token in (*visits, other)] == [None, demos[1], load()[SENIOR]]
