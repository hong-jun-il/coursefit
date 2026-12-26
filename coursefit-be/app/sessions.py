"""종정시로 로그인한 학생의 데이터를 로그인해 있는 동안만 들고 있는다.

종정시에서 읽은 이름, 이수 과목, 성적은 DB에 넣지 않고 여기에만 있다.
마지막으로 쓴 뒤 SESSION_DAYS(기본 7일)가 지나거나 로그아웃하면 지운다.

두는 곳은 둘 중 하나다.
- Redis: REDIS_URL이 있거나, 로컬 docker compose의 Redis 비밀번호(REDIS_PASSWORD)가 있을 때.
  백엔드가 다시 떠도 로그인이 유지되고, 백엔드가 여러 개여도 같은 세션을 본다.
  Redis는 디스크에 쓰지 않게 띄운다 (docker-compose.yml, deploy/k8s/35-redis.yaml). Redis가 다시 뜨면 모두 사라진다.
- 메모리: 둘 다 없을 때. 백엔드가 다시 뜨면 모두 사라지고, 백엔드 프로세스가 하나일 때만 맞는다. 테스트가 이쪽을 쓴다.

잇달아 틀린 로그인의 횟수도 같은 곳에 두고 LOCK이 지나면 지운다.
"""

import json
import os
import secrets
import threading
from datetime import UTC, datetime, timedelta
from typing import Protocol

import redis
from pydantic import ValidationError
from redis.backoff import ConstantBackoff
from redis.retry import Retry

from app import db  # noqa: F401  .env를 읽는다. 아래 build()가 그 값을 본다.
from app.demo import is_demo
from app.models import Student

# 같은 학번으로 잇달아 이만큼 틀리면 이 시간 동안 로그인을 받지 않는다. 남의 비밀번호를 넣어 보지 못하게 하려는 것이다.
MAX_FAILURES, LOCK = 5, timedelta(minutes=10)


class SessionsUnavailable(Exception):
    """세션을 두는 곳(Redis)에 닿지 못했다. 로그인이 풀린 것과는 다르다."""


class SessionStore(Protocol):
    def create(self, student: Student) -> str: ...
    def get(self, token: str) -> Student | None: ...
    def alive(self, token: str) -> bool: ...
    def drop(self, token: str) -> None: ...
    def drop_student(self, student_id: str) -> None: ...
    def ping(self) -> None: ...

    def try_login(self, student_no: str) -> bool:
        """로그인을 한 번 세고, 해 봐도 되는지 준다.

        종정시에 물어보기 전에 세어, 한꺼번에 보낸 요청도 MAX_FAILURES번까지만 물어본다.
        막힌 동안의 시도는 막힌 시간을 늘리지 않는다.
        """
        ...

    def undo_try(self, student_no: str) -> None:
        """방금 센 것을 뺀다. 종정시가 답하지 않아 비밀번호가 맞는지 알 수 없을 때 쓴다."""
        ...

    def forget_tries(self, student_no: str) -> None:
        """센 것을 지운다. 비밀번호가 맞았을 때 쓴다."""
        ...


def _ttl() -> timedelta:
    return timedelta(days=int(os.environ.get("SESSION_DAYS") or 7))


def _token(student: Student) -> str:
    """그 학생만 아는 토큰. 데모 학생은 자주 지우므로, 세션을 다 읽지 않고 찾게 가상 학번을 앞에 붙인다."""
    secret = secrets.token_urlsafe(32)
    return f"{student.id}.{secret}" if is_demo(student.id) else secret


class Sessions:
    """메모리에 둔다."""

    def __init__(self, ttl: timedelta | None = None) -> None:
        self.ttl = ttl or _ttl()
        self._items: dict[str, tuple[Student, datetime]] = {}
        self._tries: dict[str, tuple[int, datetime]] = {}  # 학번 → (횟수, 지울 때)
        self._lock = threading.Lock()

    def create(self, student: Student, now: datetime | None = None) -> str:
        """학생을 넣고 그 학생만 아는 토큰을 돌려준다. 기한이 지난 것은 이때 치운다."""
        now = now or datetime.now(UTC)
        token = _token(student)
        with self._lock:
            for old in [key for key, (_, until) in self._items.items() if until <= now]:
                del self._items[old]
            self._items[token] = (student, now + self.ttl)
        return token

    def get(self, token: str, now: datetime | None = None) -> Student | None:
        """토큰의 학생. 쓸 때마다 기한을 다시 늘린다."""
        now = now or datetime.now(UTC)
        with self._lock:
            item = self._items.get(token)
            if item is None:
                return None
            if item[1] <= now:
                del self._items[token]
                return None
            self._items[token] = (item[0], now + self.ttl)
            return item[0]

    def alive(self, token: str) -> bool:
        """로그인이 아직 살아 있는지만 본다. 기한은 늘리지 않는다 (켜 두기만 한 화면이 로그인을 붙잡아 두지 않게)."""
        with self._lock:
            item = self._items.get(token)
            return item is not None and item[1] > datetime.now(UTC)

    def drop(self, token: str) -> None:
        with self._lock:
            self._items.pop(token, None)

    def drop_student(self, student_id: str) -> None:
        """그 학생의 세션을 모두 지운다 (탈퇴할 때). 다른 기기의 로그인도 풀린다."""
        with self._lock:
            for token in [key for key, (student, _) in self._items.items() if student.id == student_id]:
                del self._items[token]

    def ping(self) -> None:
        return None

    def try_login(self, student_no: str, now: datetime | None = None) -> bool:
        now, key = now or datetime.now(UTC), student_no.lower()
        with self._lock:
            self._tries = {no: tried for no, tried in self._tries.items() if tried[1] > now}
            count = self._tries[key][0] if key in self._tries else 0
            if count >= MAX_FAILURES:
                return False
            self._tries[key] = (count + 1, now + LOCK)
            return True

    def undo_try(self, student_no: str) -> None:
        with self._lock:
            if tried := self._tries.get(student_no.lower()):
                self._tries[student_no.lower()] = (tried[0] - 1, tried[1])

    def forget_tries(self, student_no: str) -> None:
        with self._lock:
            self._tries.pop(student_no.lower(), None)


class RedisSessions:
    """Redis에 둔다. 기한은 Redis의 만료 시간으로 맡긴다."""

    PREFIX = "coursefit:session:"
    TRIES = "coursefit:login-tries:"

    def __init__(self, client: redis.Redis, ttl: timedelta | None = None) -> None:
        self.ttl = ttl or _ttl()
        self._client = client

    def create(self, student: Student) -> str:
        """학생을 넣고 그 학생만 아는 토큰을 돌려준다."""
        token = _token(student)
        try:
            self._client.set(self.PREFIX + token, student.model_dump_json(), ex=self.ttl)
        except redis.RedisError as error:
            raise SessionsUnavailable from error
        return token

    def get(self, token: str) -> Student | None:
        """토큰의 학생. 쓸 때마다 기한을 다시 늘린다."""
        try:
            raw = self._client.getex(self.PREFIX + token, ex=self.ttl)
            if raw is None:
                return None
            try:
                return Student.model_validate_json(raw)  # type: ignore[arg-type]
            except ValidationError:
                # 배포로 학생 모양이 바뀌어 전에 넣어 둔 것을 읽을 수 없다. 지우고 다시 로그인하게 한다.
                self._client.delete(self.PREFIX + token)
                return None
        except redis.RedisError as error:
            raise SessionsUnavailable from error

    def alive(self, token: str) -> bool:
        """로그인이 아직 살아 있는지만 본다. 기한은 늘리지 않는다 (켜 두기만 한 화면이 로그인을 붙잡아 두지 않게)."""
        try:
            return bool(self._client.exists(self.PREFIX + token))
        except redis.RedisError as error:
            raise SessionsUnavailable from error

    def drop(self, token: str) -> None:
        try:
            self._client.delete(self.PREFIX + token)
        except redis.RedisError as error:
            raise SessionsUnavailable from error

    def drop_student(self, student_id: str) -> None:
        """그 학생의 세션을 모두 지운다 (탈퇴할 때). 다른 기기의 로그인도 풀린다.

        학번으로 찾는 목록을 따로 두지 않아 세션을 모두 훑는다. 탈퇴는 드물고 세션은 로그인한 학생 수만큼뿐이다.
        데모 학생은 토큰에 학번이 있어 그 세션만 읽는다.
        """
        match = self.PREFIX + (f"{student_id}.*" if is_demo(student_id) else "*")
        try:
            for key in self._client.scan_iter(match=match, count=500):
                raw = self._client.get(key)
                if raw and json.loads(raw).get("id") == student_id:  # type: ignore[arg-type]
                    self._client.delete(key)
        except redis.RedisError as error:
            raise SessionsUnavailable from error

    def ping(self) -> None:
        try:
            self._client.ping()
        except redis.RedisError as error:
            raise SessionsUnavailable from error

    def try_login(self, student_no: str) -> bool:
        key = self.TRIES + student_no.lower()
        try:
            with self._client.pipeline() as pipe:  # 한꺼번에 실행해, 기한 없이 남는 것이 없게 한다
                pipe.incr(key)
                pipe.expire(key, LOCK, nx=True)
                count = pipe.execute()[0]
            if count > MAX_FAILURES:
                return False
            self._client.expire(key, LOCK)  # 마지막으로 시도한 때부터 센다
        except redis.RedisError as error:
            raise SessionsUnavailable from error
        return True

    def undo_try(self, student_no: str) -> None:
        key = self.TRIES + student_no.lower()
        try:
            with self._client.pipeline() as pipe:
                pipe.decr(key)
                pipe.expire(key, LOCK, nx=True)
                pipe.execute()
        except redis.RedisError as error:
            raise SessionsUnavailable from error

    def forget_tries(self, student_no: str) -> None:
        try:
            self._client.delete(self.TRIES + student_no.lower())
        except redis.RedisError as error:
            raise SessionsUnavailable from error


def redis_client() -> redis.Redis | None:
    """붙을 Redis. REDIS_URL이 있으면 그것을, 없으면 로컬 docker compose의 Redis를 쓴다. 둘 다 없으면 None."""
    # 잠깐 끊긴 것은 한 번 다시 해 보고, 그래도 안 되면 요청을 붙잡아 두지 않고 바로 알린다 (기본값은 열 번 다시 한다).
    options = {
        "decode_responses": True,
        "socket_connect_timeout": 2.0,
        "socket_timeout": 2.0,
        "retry": Retry(ConstantBackoff(0.1), 1),
    }
    url = os.environ.get("REDIS_URL")
    if url:
        return redis.Redis.from_url(url, **options)  # type: ignore[arg-type]
    password = os.environ.get("REDIS_PASSWORD")
    if password:
        return redis.Redis(
            host=os.environ.get("REDIS_HOST", "localhost"),
            port=int(os.environ.get("REDIS_PORT", "6379")),
            password=password,
            **options,  # type: ignore[arg-type]
        )
    return None


def build() -> SessionStore:
    client = redis_client()
    return RedisSessions(client) if client else Sessions()


sessions = build()
