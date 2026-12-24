"""1:1 채팅의 방, 메시지, 차단, 신고를 DB에서 읽고 쓴다.

로드맵을 공개한 학생이 선배(senior), 그 로드맵을 보고 말을 건 학생이 후배(junior)다.
이 파일의 함수는 학번을 받지만, 상대의 학번을 화면으로 보내지 않는 것은 부르는 쪽(app/api/chat.py)이 지킨다.
"""

from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import ColumnElement, and_, case, delete, func, insert, or_, select, true, update
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.engine import Connection
from sqlalchemy.exc import IntegrityError

from app import db, demo
from app.store import KST, store

ROOM, MESSAGE, REPORT = db.chat_room, db.chat_message, db.chat_report
SHARED, STUDENT = db.shared_roadmap, db.student

TEXT_MAX = 1000
PAGE = 30  # 한 번에 보여주는 메시지 수
ROOMS_PER_DAY = 20  # 하루에 새로 열 수 있는 채팅방 수. 여러 선배에게 같은 말을 뿌리지 못하게 한다
SNAPSHOT = 100  # 신고에 함께 남기는 최근 메시지 수


class NoRoom(Exception):
    """없는 채팅방이거나 내 채팅방이 아니다."""


class Closed(Exception):
    """둘 중 한쪽이 차단해서 보낼 수 없다."""


class NotAccepting(Exception):
    """그 선배가 후배 채팅을 받지 않는다."""


class TooManyRooms(Exception):
    """하루에 열 수 있는 채팅방을 다 열었다."""


@dataclass(frozen=True)
class Sent:
    message: dict[str, Any]
    other_id: str  # 받을 학생
    new: bool  # 방금 저장했는지. 다시 보낸 것이면 False


def _now() -> datetime:
    return datetime.now(UTC)


def clean(text: str) -> str:
    """저장할 수 없는 글자(NUL, 짝이 없는 서로게이트)를 빼고 앞뒤의 빈칸을 자른다."""
    return text.replace("\x00", "").encode("utf-8", "ignore").decode().strip()


# ---------- 채팅방 ----------
def can_start(shared: dict[str, Any], student_id: str) -> bool:
    """이 공개 로드맵의 선배에게 새로 채팅을 걸 수 있는지. 선배가 "후배 채팅 받기"를 켜 두었을 때만 된다.

    데모는 누구나 들어올 수 있으므로 데모 학생은 데모 학생하고만 채팅한다.
    내 컴퓨터에서 화면을 볼 때 넣는 가상 선배(scripts/mock_seniors.py)에게는 누구나 걸 수 있다.
    """
    senior_id = shared["student_id"]
    same_kind = demo.is_demo(senior_id) == demo.is_demo(student_id) or senior_id.startswith("mock-")
    return bool(shared["show"].get("chat")) and senior_id != student_id and same_kind


def _accepting(conn: Connection, senior_id: str) -> bool:
    show = conn.execute(select(SHARED.c.show).where(SHARED.c.student_id == senior_id, SHARED.c.public.is_(True)))
    return bool((show.scalar() or {}).get("chat"))


def open_room(senior_id: str, junior_id: str) -> int:
    """후배가 선배에게 말을 걸 방의 번호. 이미 있으면 그 방이다. 걸 수 있는지(can_start)는 부르는 쪽이 본다."""
    pair = (ROOM.c.senior_id == senior_id) & (ROOM.c.junior_id == junior_id)
    try:
        with store.engine.begin() as conn:
            found = conn.execute(select(ROOM.c.id).where(pair)).scalar()
            if found is not None:
                return found
            recent = (ROOM.c.junior_id == junior_id) & (ROOM.c.created_at > _now() - timedelta(days=1))
            if conn.execute(select(func.count()).where(recent)).scalar_one() >= ROOMS_PER_DAY:
                raise TooManyRooms
            values = {"senior_id": senior_id, "junior_id": junior_id, "created_at": _now()}
            conn.execute(pg_insert(ROOM).values(**values).on_conflict_do_nothing())
            return conn.execute(select(ROOM.c.id).where(pair)).scalar_one()
    except IntegrityError as error:
        raise NoRoom from error  # 그 사이에 선배가 탈퇴했다


def _view(row: Any, student_id: str) -> dict[str, Any]:
    """채팅방 한 행을 내 쪽에서 본 모습으로 바꾼다."""
    me, other = ("senior", "junior") if row["senior_id"] == student_id else ("junior", "senior")
    return {
        "id": row["id"],
        "side": me,
        "other": other,
        "other_id": row[f"{other}_id"],
        "left": row[f"{me}_left"],
        "other_left": row[f"{other}_left"],
        "blocked": row[f"{me}_blocked_at"] is not None,  # 내가 차단했는지
        "closed": row[f"{other}_blocked_at"] is not None,  # 상대가 차단했는지
    }


def _room(conn: Connection, room_id: int, student_id: str, lock: bool = False) -> dict[str, Any]:
    mine = or_(ROOM.c.senior_id == student_id, ROOM.c.junior_id == student_id)
    query = select(ROOM).where(ROOM.c.id == room_id, mine)
    row = conn.execute(query.with_for_update() if lock else query).mappings().first()
    if row is None:
        raise NoRoom
    return _view(row, student_id)


def room(room_id: int, student_id: str) -> dict[str, Any]:
    with store.engine.connect() as conn:
        return _room(conn, room_id, student_id)


def _my(student_id: str, name: str) -> ColumnElement[Any]:
    """내가 그 방의 어느 쪽인지에 따라 고르는 칸. _my(me, "read")는 내가 읽은 곳이다."""
    return case((ROOM.c.senior_id == student_id, ROOM.c[f"senior_{name}"]), else_=ROOM.c[f"junior_{name}"])


def _unread(student_id: str) -> ColumnElement[bool]:
    """상대가 보냈고 내가 아직 읽지 않은 메시지. 나가면서 가린 것은 세지 않는다."""
    side = case((ROOM.c.senior_id == student_id, "senior"), else_="junior")
    seen = func.greatest(_my(student_id, "read"), _my(student_id, "left"))
    return and_(MESSAGE.c.room_id == ROOM.c.id, MESSAGE.c.side != side, MESSAGE.c.id > seen)


def rooms(student_id: str) -> list[dict[str, Any]]:
    """내 채팅방, 최근에 말이 오간 순. 아직 아무 말도 없거나 내가 나간 방은 빠진다."""
    last = (
        select(MESSAGE.c.id, MESSAGE.c.side, MESSAGE.c.text, MESSAGE.c.key, MESSAGE.c.created_at)
        .where(MESSAGE.c.room_id == ROOM.c.id, MESSAGE.c.id > _my(student_id, "left"))
        .order_by(MESSAGE.c.id.desc())
        .limit(1)
        .lateral("last")
    )
    unread = select(func.count()).where(_unread(student_id)).correlate(ROOM).scalar_subquery()
    query = (
        select(
            ROOM,
            unread.label("unread"),
            last.c.id.label("last_id"),
            last.c.side.label("last_side"),
            last.c.text.label("last_text"),
            last.c.key.label("last_key"),
            last.c.created_at.label("last_at"),
        )
        .join(last, true())
        .where(or_(ROOM.c.senior_id == student_id, ROOM.c.junior_id == student_id))
        .order_by(last.c.id.desc())
    )
    with store.engine.connect() as conn:
        rows = conn.execute(query).mappings()
        return [
            {
                **_view(r, student_id),
                "unread": r["unread"],
                "last": {
                    "id": r["last_id"],
                    "side": r["last_side"],
                    "text": r["last_text"],
                    "key": r["last_key"],
                    "created_at": r["last_at"],
                },
            }
            for r in rows
        ]


def has_rooms(student_id: str) -> bool:
    mine = or_(ROOM.c.senior_id == student_id, ROOM.c.junior_id == student_id)
    with store.engine.connect() as conn:
        return conn.execute(select(ROOM.c.id).where(mine).limit(1)).first() is not None


def accepts(student_id: str) -> bool:
    """내가 후배 채팅을 받고 있는지."""
    with store.engine.connect() as conn:
        return _accepting(conn, student_id)


def unread_count(student_id: str) -> int:
    """내 채팅방을 모두 합쳐 안 읽은 메시지의 수."""
    mine = or_(ROOM.c.senior_id == student_id, ROOM.c.junior_id == student_id)
    query = select(func.count()).select_from(ROOM).join(MESSAGE, _unread(student_id)).where(mine)
    with store.engine.connect() as conn:
        return conn.execute(query).scalar_one()


def juniors(student_ids: set[str]) -> dict[str, dict[str, Any]]:
    """이 학생들의 학생 행. 선배에게 보일 입학 연도와 트랙을 여기서 고른다."""
    if not student_ids:
        return {}
    with store.engine.connect() as conn:
        rows = conn.execute(select(STUDENT).where(STUDENT.c.id.in_(student_ids))).mappings()
        return {r["id"]: dict(r) for r in rows}


# ---------- 메시지 ----------
def messages(view: dict[str, Any], before: int | None = None) -> tuple[list[dict[str, Any]], bool]:
    """채팅방의 메시지, 오래된 것부터 PAGE개까지. 더 앞의 것이 있는지도 함께 준다. before를 주면 그 앞의 것이다."""
    query = select(MESSAGE).where(MESSAGE.c.room_id == view["id"], MESSAGE.c.id > view["left"])
    if before is not None:
        query = query.where(MESSAGE.c.id < before)
    with store.engine.connect() as conn:
        rows = [dict(r) for r in conn.execute(query.order_by(MESSAGE.c.id.desc()).limit(PAGE + 1)).mappings()]
    return rows[:PAGE][::-1], len(rows) > PAGE


def send(room_id: int, student_id: str, key: str, text: str) -> Sent:
    """메시지를 저장한다. 같은 key로 이미 저장한 것이면 그것을 돌려주고 새로 넣지 않는다.

    방 하나의 메시지는 한 번에 하나씩만 넣는다(행 잠금). 그래야 번호 순서가 곧 저장된 순서라서,
    화면이 "이 번호 다음"만 보고도 빠뜨리지 않는다.
    """
    with store.engine.begin() as conn:
        view = _room(conn, room_id, student_id, lock=True)
        side = view["side"]
        same = (MESSAGE.c.room_id == room_id) & (MESSAGE.c.side == side) & (MESSAGE.c.key == key)
        again = conn.execute(select(MESSAGE).where(same)).mappings().first()
        if again is not None:
            return Sent(dict(again), view["other_id"], new=False)
        if view["blocked"] or view["closed"]:
            raise Closed
        first = conn.execute(select(MESSAGE.c.id).where(MESSAGE.c.room_id == room_id).limit(1)).first() is None
        # 방만 열어 둔 사이에 선배가 채팅 받기를 껐으면 첫마디를 보낼 수 없다. 이미 시작한 대화는 이어 갈 수 있다
        if first and side == "junior" and not _accepting(conn, view["other_id"]):
            raise NotAccepting
        values = {"room_id": room_id, "side": side, "text": text, "key": key, "created_at": _now()}
        row = conn.execute(insert(MESSAGE).values(**values).returning(MESSAGE)).mappings().one()
        conn.execute(update(ROOM).where(ROOM.c.id == room_id).values({f"{side}_read": row["id"]}))
        return Sent(dict(row), view["other_id"], new=True)


def mark_read(room_id: int, student_id: str, message_id: int) -> bool:
    """이 메시지까지 읽은 것으로 한다. 읽은 곳이 앞으로 나아갔을 때만 True."""
    with store.engine.begin() as conn:
        read = ROOM.c[f"{_room(conn, room_id, student_id)['side']}_read"]
        real = select(MESSAGE.c.id).where(MESSAGE.c.id == message_id, MESSAGE.c.room_id == room_id).exists()
        changed = update(ROOM).where(ROOM.c.id == room_id, read < message_id, real).values({read.name: message_id})
        return conn.execute(changed).rowcount > 0


# ---------- 나가기, 차단, 신고 ----------
def leave(room_id: int, student_id: str) -> None:
    """채팅방을 나간다. 지금까지의 대화가 나에게 보이지 않고, 상대가 다시 말을 걸면 그때부터 새로 보인다."""
    with store.engine.begin() as conn:
        view = _room(conn, room_id, student_id, lock=True)
        last = conn.execute(select(func.max(MESSAGE.c.id)).where(MESSAGE.c.room_id == room_id)).scalar() or 0
        side = view["side"]
        conn.execute(update(ROOM).where(ROOM.c.id == room_id).values({f"{side}_left": last, f"{side}_read": last}))
        # 둘 다 나가서 이제 아무에게도 보이지 않는 메시지는 지운다
        gone = MESSAGE.c.id <= min(last, view["other_left"])
        conn.execute(delete(MESSAGE).where(MESSAGE.c.room_id == room_id, gone))


def set_blocked(room_id: int, student_id: str, on: bool) -> str:
    """상대를 차단하거나 푼다. 상대의 학번을 돌려준다 (그쪽 화면도 바뀌어야 한다)."""
    with store.engine.begin() as conn:
        view = _room(conn, room_id, student_id, lock=True)
        value = _now() if on else None
        conn.execute(update(ROOM).where(ROOM.c.id == room_id).values({f"{view['side']}_blocked_at": value}))
        return view["other_id"]


SIDE_NAMES = {"senior": "선배", "junior": "후배"}


def report(room_id: int, student_id: str, reason: str, detail: str | None) -> bool:
    """상대를 신고한다. 신고한 학생에게 보이는 최근 대화를 함께 남긴다. 상대가 한 말이 없으면 False."""
    with store.engine.begin() as conn:
        view = _room(conn, room_id, student_id)
        shown = select(MESSAGE).where(MESSAGE.c.room_id == room_id, MESSAGE.c.id > view["left"])
        rows = list(conn.execute(shown.order_by(MESSAGE.c.id.desc()).limit(SNAPSHOT)).mappings())[::-1]
        if all(r["side"] == view["side"] for r in rows):
            return False
        lines = [
            f"[{SIDE_NAMES[r['side']]} {r['created_at'].astimezone(KST):%Y.%m.%d %H:%M}] {r['text']}" for r in rows
        ]
        values = {
            "student_id": student_id,
            "room_id": room_id,
            "last_id": rows[-1]["id"],
            "author_id": view["other_id"],
            "reason": reason,
            "detail": detail,
            "snapshot": "\n".join(lines),
            "created_at": _now(),
        }
        conn.execute(pg_insert(REPORT).values(**values).on_conflict_do_nothing())
    return True


# ---------- 탈퇴 ----------
def forget(conn: Connection, student_id: str, gone: str) -> list[tuple[str, int]]:
    """탈퇴하는 학생의 신고 기록에서 학번과 대화를 지운다. 방과 메시지는 학생 행을 따라 지워진다.

    함께 사라질 방의 상대와 방 번호를 돌려준다.
    """
    blank = {"author_id": gone, "snapshot": "", "detail": None}
    conn.execute(update(REPORT).where(REPORT.c.author_id == student_id).values(**blank))
    query = select(ROOM).where(or_(ROOM.c.senior_id == student_id, ROOM.c.junior_id == student_id))
    return [(_view(r, student_id)["other_id"], r["id"]) for r in conn.execute(query).mappings()]
