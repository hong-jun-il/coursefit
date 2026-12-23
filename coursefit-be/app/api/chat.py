"""1:1 채팅 화면 (시안 4c-3 채팅 시작, 4c-4 채팅 목록, 4c-6 채팅방).

메시지를 보내고 받는 것과 읽은 표시는 웹소켓(/api/chat/ws)으로, 목록과 지난 대화, 나가기·차단·신고는 보통의 API로 한다.
상대의 학번, 이름, 닉네임은 어떤 응답에도 넣지 않는다.
후배에게는 선배가 공개한 카드만, 선배에게는 후배의 입학 연도와 트랙만 보인다.
"""

import asyncio
import json
import logging
import os
import threading
import time
from collections import deque
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from typing import Annotated, Any, Literal

import anyio
from fastapi import APIRouter, HTTPException, WebSocket, WebSocketDisconnect
from pydantic import BaseModel, Field, StringConstraints, TypeAdapter, ValidationError
from sqlalchemy.exc import SQLAlchemyError

from app import chat as data
from app.api.community import settled_tracks
from app.api.deps import CatalogDep, StudentDep
from app.api.seniors import card_view
from app.catalog import Catalog
from app.hub import Event, Line, hub
from app.sessions import SessionsUnavailable, sessions
from app.store import store

router = APIRouter(prefix="/api/chat")
log = logging.getLogger(__name__)

Id = Annotated[int, Field(ge=1, le=2**31 - 1)]  # DB의 정수 칸에 들어가는 번호

NO_ROOM = "없어진 채팅방이에요."
NOT_ACCEPTING = "지금은 채팅을 받지 않는 선배예요."


# ---------- 화면에 보일 모습 ----------
def _message(row: dict[str, Any], mine: bool) -> dict[str, Any]:
    """메시지 하나. 내가 보낸 것에는 보낸 화면이 붙인 이름(key)도 준다. 화면이 아직 답을 못 받은 것과 짝을 맞춘다."""
    view = {"id": row["id"], "mine": mine, "text": row["text"], "at": row["created_at"].isoformat()}
    return {**view, "key": row["key"]} if mine else view


def _partners(rooms: list[dict[str, Any]], catalog: Catalog) -> dict[int, dict[str, Any]]:
    """방마다 상대의 모습. 선배가 로드맵 공개를 껐으면 card가 비어 있다."""
    cards = store.shared_roadmaps_of({r["other_id"] for r in rooms if r["other"] == "senior"})
    people = data.juniors({r["other_id"] for r in rooms if r["other"] == "junior"})
    out: dict[int, dict[str, Any]] = {}
    for r in rooms:
        if r["other"] == "senior":
            row = cards.get(r["other_id"])
            card = card_view(row, catalog) if row else None
            keys = ("id", "cohort", "result", "job", "place", "tracks")
            out[r["id"]] = {"role": "senior", "card": card and {k: card[k] for k in keys}}
        else:
            person = people[r["other_id"]]
            units = settled_tracks(
                (person["track1_id"], person["track2_id"]),
                person["program_status"],
                person["year"],
                person["admission_unit_id"],
                catalog,
            )
            out[r["id"]] = {
                "role": "junior",
                "cohort": f"{person['cohort'] % 100:02d}학번",
                "tracks": [catalog.units[u]["name"] for u in units],
            }
    return out


# ---------- 목록과 채팅방 ----------
@router.get("/me")
def me(student: StudentDep) -> dict[str, Any]:
    """앱을 켤 때 보는 값: 웹소켓을 열어 둘지(live), 어느 주소로 열지(socket), 안 읽은 메시지 수.

    채팅할 일이 없는 학생은 웹소켓을 열지 않는다. socket이 비어 있으면 화면과 같은 주소로 연다.
    """
    return {
        "live": data.has_rooms(student.id) or data.accepts(student.id),
        "socket": os.environ.get("CHAT_SOCKET_URL") or None,
        "unread": data.unread_count(student.id),
    }


@router.get("/rooms")
def rooms(student: StudentDep, catalog: CatalogDep) -> dict[str, Any]:
    """4c-4 채팅 목록: 선배와 나눈 채팅과, 내 로드맵을 보고 후배가 보낸 채팅."""
    rows = data.rooms(student.id)
    partners = _partners(rows, catalog)
    return {
        "items": [
            {
                "id": r["id"],
                "partner": partners[r["id"]],
                "last": _message(r["last"], r["last"]["side"] == r["side"]),
                "unread": r["unread"],
            }
            for r in rows
        ]
    }


class OpenIn(BaseModel):
    shared_id: Id


@router.post("/rooms")
def open_room(body: OpenIn, student: StudentDep) -> dict[str, Any]:
    """4c-3 선배 로드맵의 "채팅하기". 그 선배와의 채팅방을 연다. 이미 있으면 그 방이다."""
    row = store.shared_roadmap(student.id, body.shared_id)
    if row is None:
        raise HTTPException(status_code=404, detail="공개하지 않은 로드맵이에요.")
    if row["student_id"] == student.id:
        raise HTTPException(status_code=409, detail="내 로드맵이에요.")
    if not data.can_start(row, student.id):
        raise HTTPException(status_code=403, detail=NOT_ACCEPTING)
    try:
        return {"id": data.open_room(row["student_id"], student.id)}
    except data.TooManyRooms as error:
        raise HTTPException(status_code=429, detail="오늘은 새 채팅을 더 시작할 수 없어요.") from error
    except data.NoRoom as error:
        raise HTTPException(status_code=404, detail="공개하지 않은 로드맵이에요.") from error


def _mine(room_id: int, student_id: str) -> dict[str, Any]:
    try:
        return data.room(room_id, student_id)
    except data.NoRoom as error:
        raise HTTPException(status_code=404, detail=NO_ROOM) from error


@router.get("/rooms/{room_id}")
def room(room_id: Id, student: StudentDep, catalog: CatalogDep, before: Id | None = None) -> dict[str, Any]:
    """4c-6 채팅방: 상대와 최근 메시지. before를 주면 그 메시지보다 앞의 것이다."""
    view = _mine(room_id, student.id)
    found, more = data.messages(view, before)
    return {
        "id": view["id"],
        "partner": _partners([view], catalog)[view["id"]],
        "blocked": view["blocked"],  # 내가 차단했는지
        "closed": view["closed"],  # 상대가 차단해서 보낼 수 없는지
        "messages": [_message(m, m["side"] == view["side"]) for m in found],
        "more": more,
    }


# ---------- 나가기, 차단, 신고 ----------
def _changed(room_id: int) -> Event:
    """그 방이 바뀌었으니 다시 받으라는 소식."""
    return {"type": "room", "room": room_id}


@router.post("/rooms/{room_id}/leave")
def leave(room_id: Id, student: StudentDep) -> dict[str, Any]:
    _mine(room_id, student.id)
    data.leave(room_id, student.id)
    hub.tell(student.id, _changed(room_id))
    return {"ok": True}


class BlockIn(BaseModel):
    on: bool


@router.put("/rooms/{room_id}/block")
def block(room_id: Id, body: BlockIn, student: StudentDep) -> dict[str, Any]:
    """상대를 차단하거나 푼다. 차단하면 서로 보낼 수 없다."""
    _mine(room_id, student.id)
    other_id = data.set_blocked(room_id, student.id, body.on)
    for student_id in (student.id, other_id):
        hub.tell(student_id, _changed(room_id))
    return {"blocked": body.on}


class ReportIn(BaseModel):
    reason: Literal["욕설 · 비하", "광고 · 홍보", "개인정보 노출", "음란하거나 불쾌한 내용", "기타"]
    detail: Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)] = ""


@router.post("/rooms/{room_id}/report")
def report(room_id: Id, body: ReportIn, student: StudentDep) -> dict[str, Any]:
    """상대를 신고한다. 신고한 때까지의 최근 대화가 함께 남는다."""
    _mine(room_id, student.id)
    if body.reason == "기타" and not body.detail:
        raise HTTPException(status_code=422, detail="신고하는 까닭을 적어 주세요.")
    if not data.report(room_id, student.id, body.reason, data.clean(body.detail) or None):
        raise HTTPException(status_code=409, detail="상대가 보낸 메시지가 없어요.")
    return {"ok": True}


# ---------- 웹소켓 ----------
# 화면이 보내는 것: auth(맨 처음 한 번), send, read, ping
# 서버가 보내는 것: ready, message, failed, read, room, sync, pong
class Auth(BaseModel):
    type: Literal["auth"]
    token: Annotated[str, Field(max_length=200)]


class Send(BaseModel):
    type: Literal["send"]
    room: Id
    key: Annotated[str, Field(pattern=r"^[A-Za-z0-9-]{1,36}$")]
    text: str


class Read(BaseModel):
    type: Literal["read"]
    room: Id
    id: Id


class Ping(BaseModel):
    type: Literal["ping"]


Frame = Send | Read | Ping
FRAME: TypeAdapter[Frame] = TypeAdapter(Annotated[Frame, Field(discriminator="type")])

# 웹소켓을 닫는 까닭. 화면은 이 번호를 보고 다시 붙을지 정한다 (coursefit-fe/src/features/chat/socket.ts)
LOGGED_OUT = 4401  # 로그인이 풀렸다. 다시 붙어도 소용없다
TOO_MUCH = 4429  # 화면을 너무 많이 열었거나, 너무 빨리 보내거나, 너무 느리게 받는다
BUSY = 1013  # 잠시 뒤에 다시 붙으면 된다
BAD_DATA = 1003

HELLO_SECONDS = 5.0  # 붙은 뒤 이 안에 로그인을 확인하지 못하면 끊는다


class Pace:
    """정해진 시간에 정해진 횟수까지만 허락한다. 이 프로세스 안에서만 센다."""

    def __init__(self, limit: int, seconds: float) -> None:
        self.limit, self.seconds = limit, seconds
        self._times: dict[str, deque[float]] = {}
        self._lock = threading.Lock()

    def allow(self, who: str = "") -> bool:
        now = time.monotonic()
        with self._lock:
            if len(self._times) > 1000:  # 한동안 보내지 않은 학생은 잊는다
                self._times = {k: v for k, v in self._times.items() if v and v[-1] > now - self.seconds}
            times = self._times.setdefault(who, deque())
            while times and times[0] <= now - self.seconds:
                times.popleft()
            if len(times) >= self.limit:
                return False
            times.append(now)
            return True


message_pace = Pace(30, 60)  # 한 학생이 1분에 보낼 수 있는 메시지 수

# 웹소켓이 DB와 Redis를 쓸 때의 전용 스레드. 보통의 API와 나눠 쓰지 않으므로,
# 종정시 로그인처럼 오래 걸리는 요청이 몰려도 채팅이 멈추지 않는다.
_desk = ThreadPoolExecutor(max_workers=5, thread_name_prefix="chat")


async def _work[T](job: Callable[..., T], *args: Any) -> T:
    return await asyncio.get_running_loop().run_in_executor(_desk, job, *args)


@router.websocket("/ws")
async def socket(ws: WebSocket) -> None:
    await ws.accept()
    code = await _serve(ws)
    if code is None:
        return
    try:
        async with asyncio.timeout(5):  # 받는 쪽이 멈춰 있으면 닫는다는 말도 나가지 않는다
            await ws.close(code)
    except (WebSocketDisconnect, RuntimeError, TimeoutError):
        pass  # 그 사이에 화면이 먼저 닫았다


async def _serve(ws: WebSocket) -> int | None:
    """첫 메시지로 로그인을 확인하고, 화면이 닫을 때까지 주고받는다.

    서버가 닫아야 하면 그 까닭(번호)을, 화면이 먼저 닫았으면 None을 돌려준다.
    로그인 토큰을 주소에 적으면 서버와 프록시의 접속 기록에 남아서, 붙은 뒤 첫 메시지로 받는다.
    """
    try:
        async with asyncio.timeout(HELLO_SECONDS):
            token = Auth.model_validate_json(await ws.receive_text()).token
        student_id = await _work(_student_of, token)
    except WebSocketDisconnect:
        return None
    except (ValidationError, KeyError):
        return BAD_DATA
    except (TimeoutError, SessionsUnavailable, SQLAlchemyError):
        return BUSY
    if student_id is None:
        return LOGGED_OUT

    line = Line(student_id)
    hub.join(line)
    try:
        line.put(json.dumps({"type": "ready"}))
        async with anyio.create_task_group() as tasks:
            line.cut = tasks.cancel_scope.cancel
            tasks.start_soon(_pour, ws, line)
            code = await _hear(ws, line, token, student_id)
            tasks.cancel_scope.cancel()
            return code
    finally:
        hub.leave(line)
    return TOO_MUCH  # 주고받던 중에 끊겼다 (line.cut)


def _student_of(token: str) -> str | None:
    student = sessions.get(token)
    return student.id if student and store.get_program(student.id) else None


async def _pour(ws: WebSocket, line: Line) -> None:
    """줄에 쌓이는 소식을 화면에 보낸다."""
    try:
        while True:
            await ws.send_text(await line.next())
    except (WebSocketDisconnect, RuntimeError):
        if line.cut:
            line.cut()


async def _hear(ws: WebSocket, line: Line, token: str, student_id: str) -> int | None:
    """화면이 보내는 것을 하나씩 처리한다. 닫을 까닭이 생기면 그 번호를, 화면이 먼저 닫았으면 None을 돌려준다."""
    pace = Pace(100, 10)
    while True:
        try:
            raw = await ws.receive_text()
        except WebSocketDisconnect:
            return None
        except KeyError:  # 글자가 아닌 것을 보냈다
            return BAD_DATA
        if not pace.allow():
            return TOO_MUCH
        try:
            frame = FRAME.validate_json(raw)
        except ValidationError:
            continue
        try:
            answer = await _work(_answer, frame, token, student_id)
        except SessionsUnavailable:
            return BUSY
        if answer is None:
            return LOGGED_OUT
        if answer:
            line.put(json.dumps(answer, ensure_ascii=False))


def _answer(frame: Frame, token: str, student_id: str) -> Event | None:
    """화면이 보낸 것 하나를 처리하고 그 화면에 돌려줄 답을 만든다. 답할 것이 없으면 {}, 로그인이 풀렸으면 None이다."""
    # 메시지를 보낼 때만 로그인 기한을 늘린다. 켜 두기만 한 화면은 늘리지 않는다
    alive = sessions.get(token) is not None if isinstance(frame, Send) else sessions.alive(token)
    if not alive:
        return None
    if isinstance(frame, Ping):
        return {"type": "pong"}
    if isinstance(frame, Read):
        _read(frame, student_id)
        return {}
    return _send(frame, student_id)


def _read(frame: Read, student_id: str) -> None:
    try:
        moved = data.mark_read(frame.room, student_id, frame.id)
    except data.NoRoom:
        return
    except SQLAlchemyError:
        log.exception("읽은 곳을 적지 못함")
        return
    if moved:  # 다른 기기의 안 읽은 표시도 없앤다
        hub.tell(student_id, {"type": "read", "room": frame.room, "id": frame.id})


def _send(frame: Send, student_id: str) -> Event:
    """메시지를 저장하고 양쪽 화면에 알린다."""

    def failed(reason: str) -> Event:
        return {"type": "failed", "room": frame.room, "key": frame.key, "reason": reason}

    text = data.clean(frame.text)
    if not text:
        return failed("보낼 내용이 없어요.")
    if len(text) > data.TEXT_MAX:
        return failed(f"메시지는 {data.TEXT_MAX:,}자까지 보낼 수 있어요.")
    if not message_pace.allow(student_id):
        return failed("너무 빨리 보냈어요. 잠시 뒤에 다시 보내 주세요.")
    try:
        sent = data.send(frame.room, student_id, frame.key, text)
    except data.NoRoom:
        return failed(NO_ROOM)
    except data.Closed:
        return failed("메시지를 보낼 수 없는 채팅이에요.")
    except data.NotAccepting:
        return failed(NOT_ACCEPTING)
    except SQLAlchemyError:
        log.exception("메시지를 저장하지 못함")
        return failed("보내지 못했어요. 잠시 뒤에 다시 보내 주세요.")
    mine = {"type": "message", "room": frame.room, "message": _message(sent.message, True)}
    if sent.new:
        hub.tell(sent.other_id, {**mine, "message": _message(sent.message, False)})
        hub.tell(student_id, mine)  # 내가 켜 둔 다른 화면에도 보인다
    return mine
