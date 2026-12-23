"""열려 있는 화면(웹소켓)에 소식을 보낸다. 지금은 채팅만 쓴다.

백엔드가 여러 개 떠 있으면 받을 학생이 다른 백엔드에 붙어 있을 수 있다. 그래서 소식을 Redis의 채널 하나에 올리고,
백엔드마다 그 채널을 듣다가 자기에게 붙어 있는 학생에게만 넘긴다. Redis에는 저장하지 않고 지나가기만 한다.
Redis 설정이 없으면(로컬, 테스트) 이 프로세스에 붙은 화면에 바로 넘긴다.

소식은 놓칠 수 있다 (화면이나 Redis의 연결이 끊긴 동안). 원본은 DB에 있으므로, 화면은 다시 붙을 때와 "sync"를 받았을 때
처음부터 다시 받는다.
"""

import asyncio
import json
import logging
import threading
from collections.abc import Callable
from typing import Any

import redis

from app.sessions import redis_client

log = logging.getLogger(__name__)

CHANNEL = "coursefit:hub"
QUIET = 10.0  # 이만큼(초) 조용하면 Redis가 살아 있는지 물어본다
LINE_MAX = 200  # 한 화면에 쌓아 둘 수 있는 소식의 수
LINES_PER_STUDENT = 10  # 한 학생이 한 백엔드에 열어 둘 수 있는 화면의 수

Event = dict[str, Any]


class Line:
    """화면 하나로 가는 줄. 어느 스레드에서 넣어도 되고, 꺼내는 것은 그 화면의 이벤트 루프가 한다.

    받는 쪽이 느려서 줄이 가득 차면 끊는다(cut). 화면은 다시 붙어서 처음부터 다시 받는다.
    """

    def __init__(self, student_id: str) -> None:
        self.student_id = student_id
        self.cut: Callable[[], None] | None = None
        self._loop = asyncio.get_running_loop()
        self._queue: asyncio.Queue[str] = asyncio.Queue(LINE_MAX)

    def put(self, text: str) -> None:
        self._later(lambda: self._push(text))

    def close(self) -> None:
        self._later(self._cut)

    async def next(self) -> str:
        return await self._queue.get()

    def _later(self, action: Callable[[], None]) -> None:
        try:
            self._loop.call_soon_threadsafe(action)
        except RuntimeError:
            pass  # 화면이 닫히면서 이벤트 루프도 끝났다

    def _push(self, text: str) -> None:
        try:
            self._queue.put_nowait(text)
        except asyncio.QueueFull:
            self._cut()

    def _cut(self) -> None:
        if self.cut:
            self.cut()


class Hub:
    def __init__(self, client: redis.Redis | None) -> None:
        self._redis = client
        self._lines: dict[str, list[Line]] = {}
        self._lock = threading.Lock()
        self._stop = threading.Event()
        self._thread: threading.Thread | None = None

    # ---------- 화면 ----------
    def join(self, line: Line) -> None:
        """화면을 붙인다. 한 학생의 화면이 너무 많으면 가장 오래된 것을 끊는다."""
        with self._lock:
            mine = self._lines.setdefault(line.student_id, [])
            mine.append(line)
            old = mine.pop(0) if len(mine) > LINES_PER_STUDENT else None
        if old:
            old.close()

    def leave(self, line: Line) -> None:
        with self._lock:
            mine = self._lines.get(line.student_id, [])
            if line in mine:
                mine.remove(line)
            if not mine:
                self._lines.pop(line.student_id, None)

    # ---------- 소식 ----------
    def tell(self, student_id: str, event: Event) -> None:
        """그 학생이 열어 둔 모든 화면에 보낸다. 어느 백엔드에 붙어 있든 간다."""
        packed = json.dumps({"to": student_id, "event": event}, ensure_ascii=False)
        if self._redis is not None:
            try:
                self._redis.publish(CHANNEL, packed)
                return
            except redis.RedisError as error:
                log.warning("Redis에 소식을 올리지 못해 이 백엔드에 붙은 화면에만 보냄: %s", type(error).__name__)
        self._deliver(packed)

    def _deliver(self, packed: str) -> None:
        item = json.loads(packed)
        with self._lock:
            lines = list(self._lines.get(item["to"], []))
        text = json.dumps(item["event"], ensure_ascii=False)
        for line in lines:
            line.put(text)

    def _sync_all(self) -> None:
        with self._lock:
            lines = [line for mine in self._lines.values() for line in mine]
        for line in lines:
            line.put('{"type": "sync"}')

    # ---------- Redis 듣기 ----------
    def start(self) -> None:
        if self._redis is None or self._thread:
            return
        self._thread = threading.Thread(target=self._listen, name="hub", daemon=True)
        self._thread.start()

    def stop(self) -> None:
        self._stop.set()

    def _listen(self) -> None:
        """채널을 듣는다. 끊기면 1초 뒤에 다시 붙는다."""
        assert self._redis is not None
        while not self._stop.is_set():
            try:
                with self._redis.pubsub() as channel:
                    channel.subscribe(CHANNEL)
                    self._hear(channel)
            except redis.RedisError as error:
                log.warning("Redis의 소식을 듣지 못함, 다시 붙는 중: %s", type(error).__name__)
                self._stop.wait(1)

    def _hear(self, channel: Any) -> None:
        asked = False  # 살아 있는지 물어보고 답을 기다리는 중인지
        while not self._stop.is_set():
            item = channel.get_message(timeout=QUIET)
            if item is None:
                if asked:
                    raise redis.ConnectionError("답이 없음")
                channel.ping()
                asked = True
                continue
            asked = False
            if item["type"] == "message":
                self._deliver(item["data"])
            elif item["type"] == "subscribe":
                # 방금 붙었다. 끊겨 있던 동안 지나간 소식이 있을 수 있어 화면들이 다시 받게 한다
                self._sync_all()


hub = Hub(redis_client())
