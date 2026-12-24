"""관리자 계정과 로그인.

학생 계정과 따로 둔다. 이메일과 비밀번호로 로그인하고, 계정은 전체 관리자가 초대해서 만든다.
메일을 보내는 기능은 아직 없다. 초대하면 비밀번호를 정하는 링크를 만들어 주고, 관리자가 그 링크를 직접 전한다.
맨 처음의 전체 관리자는 명령으로 만든다 (app/create_admin.py).

비밀번호, 링크에 든 값, 로그인한 브라우저에 준 값은 DB에 그대로 두지 않고 해시만 둔다.
"""

import hashlib
import hmac
import secrets
from collections.abc import Iterator
from contextlib import contextmanager
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from threading import BoundedSemaphore
from typing import Any, Literal

from sqlalchemy import delete, insert, select, update
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.engine import Connection
from sqlalchemy.exc import IntegrityError

from app import db
from app.store import store

ACCOUNT, SESSION, ATTEMPT = db.admin_account, db.admin_session, db.admin_attempt

Role = Literal["all", "college", "community"]
Menu = Literal["graduation", "curriculum", "demand", "stats", "reports", "jobs", "accounts"]
# 역할마다 열 수 있는 메뉴. 화면의 메뉴 순서이기도 하다
MENUS: dict[str, tuple[Menu, ...]] = {
    "all": ("graduation", "curriculum", "demand", "stats", "reports", "jobs", "accounts"),
    "college": ("graduation", "curriculum", "demand", "stats"),
    "community": ("reports",),
}

LINK_KEEP = timedelta(days=7)  # 비밀번호를 정하는 링크를 쓸 수 있는 기간
SESSION_KEEP = timedelta(hours=12)  # 마지막으로 쓴 뒤 로그인이 풀리기까지
SEEN_EVERY = timedelta(minutes=10)  # 마지막 접속을 다시 적는 간격. 요청마다 쓰지 않으려고 둔다
MAX_FAILURES, LOCK = 5, timedelta(minutes=10)  # 잇달아 이만큼 틀리면 이 시간 동안 로그인을 받지 않는다
PASSWORD_MIN, PASSWORD_MAX = 8, 100


class LoginFailed(Exception):
    """이메일이나 비밀번호가 맞지 않는다."""


class LoginLocked(Exception):
    """여러 번 틀려서 잠시 로그인을 받지 않는다."""


class Busy(Exception):
    """비밀번호를 확인하는 요청이 몰려서 지금은 받을 수 없다."""


class LinkInvalid(Exception):
    """이미 썼거나 기한이 지난 링크다."""


class EmailTaken(Exception):
    """이미 있는 관리자의 이메일이다."""


@dataclass(frozen=True)
class Admin:
    id: int
    email: str
    role: Role
    college: str | None

    @property
    def name(self) -> str:
        """화면과 이력에 적히는 이름."""
        return name_of(self.role, self.college)

    @property
    def menus(self) -> tuple[Menu, ...]:
        return MENUS[self.role]


def name_of(role: str, college: str | None) -> str:
    return college or ("커뮤니티 운영" if role == "community" else "학사운영팀")


def _now() -> datetime:
    return datetime.now(UTC)


def _digest(token: str) -> str:
    """링크와 세션의 값은 추측할 수 없게 길어서, 비밀번호와 달리 빠른 해시로 충분하다."""
    return hashlib.sha256(token.encode()).hexdigest()


def clean_email(email: str) -> str:
    return email.strip().lower()


# ---------- 비밀번호 ----------
# scrypt의 세기. OWASP가 권하는 조합 가운데 메모리를 가장 적게 쓰는 것이다 (한 번에 16MB)
SCRYPT = {"n": 2**14, "r": 8, "p": 5}
# 함께 해시할 수 있는 수와, 자리를 기다리는 시간(초)
_seats, SEAT_WAIT = BoundedSemaphore(4), 1.0


@contextmanager
def _seat() -> Iterator[None]:
    """비밀번호를 해시할 자리를 하나 잡는다. 로그인 요청이 몰려도 메모리가 모자라 서버가 꺼지지 않게 한다."""
    if not _seats.acquire(timeout=SEAT_WAIT):
        raise Busy
    try:
        yield
    finally:
        _seats.release()


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    key = hashlib.scrypt(password.encode(), salt=salt, dklen=32, **SCRYPT)
    return "$".join(["scrypt", *(str(v) for v in SCRYPT.values()), salt.hex(), key.hex()])


def password_matches(password: str, stored: str) -> bool:
    _, n, r, p, salt, key = stored.split("$")
    tried = hashlib.scrypt(password.encode(), salt=bytes.fromhex(salt), dklen=32, n=int(n), r=int(r), p=int(p))
    return hmac.compare_digest(tried, bytes.fromhex(key))


# 없는 이메일에도 비밀번호를 견주는 만큼 시간을 쓴다. 걸린 시간으로 어떤 이메일이 있는지 알 수 없게 한다
_NOBODY = hash_password(secrets.token_urlsafe(16))


# ---------- 로그인 ----------
def login(email: str, password: str) -> str:
    """로그인하고 브라우저에 줄 값을 돌려준다."""
    email, now = clean_email(email), _now()
    with _seat():
        with store.engine.begin() as conn:
            if _count_try(conn, email, now) > MAX_FAILURES:
                raise LoginLocked  # 센 것도 되돌아가므로, 막힌 동안 더 시도해도 막힌 시간이 늘어나지 않는다
            row = conn.execute(select(ACCOUNT).where(ACCOUNT.c.email == email)).mappings().first()
        stored = row["password_hash"] if row else None
        matched = password_matches(password, stored or _NOBODY)
    if not matched or row is None or stored is None:
        raise LoginFailed
    with store.engine.begin() as conn:
        # 견주는 사이에 비밀번호를 새로 정했거나 계정을 지웠으면 들여보내지 않는다
        same = (ACCOUNT.c.id == row["id"]) & (ACCOUNT.c.password_hash == stored)
        if conn.execute(select(ACCOUNT.c.id).where(same).with_for_update()).first() is None:
            raise LoginFailed
        conn.execute(delete(ATTEMPT).where(ATTEMPT.c.email == email))
        return _open_session(conn, row["id"], now)


def _count_try(conn: Connection, email: str, now: datetime) -> int:
    """몇 번째 시도인지. 비밀번호를 견주기 전에 세어, 한꺼번에 보낸 요청도 MAX_FAILURES번까지만 견준다."""
    conn.execute(delete(ATTEMPT).where(ATTEMPT.c.at < now - LOCK))  # 지난 기록을 치운다
    query = pg_insert(ATTEMPT).values(email=email, failures=1, at=now)
    query = query.on_conflict_do_update(index_elements=["email"], set_={"failures": ATTEMPT.c.failures + 1, "at": now})
    return int(conn.execute(query.returning(ATTEMPT.c.failures)).scalar_one())


def _open_session(conn: Connection, admin_id: int, now: datetime) -> str:
    token = secrets.token_urlsafe(32)
    conn.execute(delete(SESSION).where(SESSION.c.until < now))
    conn.execute(insert(SESSION).values(token_hash=_digest(token), admin_id=admin_id, until=now + SESSION_KEEP))
    conn.execute(update(ACCOUNT).where(ACCOUNT.c.id == admin_id).values(seen_at=now))
    return token


def current(token: str) -> Admin | None:
    """로그인한 관리자. 역할은 요청마다 DB에서 읽으므로, 바꾸거나 지우면 바로 반영된다."""
    now, mine = _now(), SESSION.c.token_hash == _digest(token)
    query = select(ACCOUNT, SESSION.c.until).join(SESSION, SESSION.c.admin_id == ACCOUNT.c.id)
    with store.engine.connect() as conn:
        row = conn.execute(query.where(mine & (SESSION.c.until > now))).mappings().first()
    if row is None:
        return None
    if row["until"] < now + SESSION_KEEP - SEEN_EVERY:  # 이 브라우저에서 한동안 쓰지 않다가 다시 쓴다
        with store.engine.begin() as conn:
            conn.execute(update(SESSION).where(mine).values(until=now + SESSION_KEEP))
            conn.execute(update(ACCOUNT).where(ACCOUNT.c.id == row["id"]).values(seen_at=now))
    return _admin(row)


def logout(token: str) -> None:
    with store.engine.begin() as conn:
        conn.execute(delete(SESSION).where(SESSION.c.token_hash == _digest(token)))


def _admin(row: Any) -> Admin:
    return Admin(id=row["id"], email=row["email"], role=row["role"], college=row["college"])


# ---------- 계정 ----------
def accounts() -> list[dict[str, Any]]:
    """모든 계정. 전체 관리자, 단과대, 커뮤니티 운영 순서로 준다."""
    with store.engine.connect() as conn:
        rows = [dict(r) for r in conn.execute(select(ACCOUNT)).mappings()]
    order = list(MENUS)
    return sorted(rows, key=lambda r: (order.index(r["role"]), r["college"] or "", r["email"]))


def account(admin_id: int) -> Admin | None:
    with store.engine.connect() as conn:
        row = conn.execute(select(ACCOUNT).where(ACCOUNT.c.id == admin_id)).mappings().first()
    return _admin(row) if row else None


def invite(email: str, role: Role, college: str | None) -> tuple[int, str]:
    """계정을 만들고, 비밀번호를 정할 링크에 넣을 값을 돌려준다. 값은 이때만 알 수 있다."""
    now, token = _now(), secrets.token_urlsafe(32)
    values = {
        "email": clean_email(email),
        "role": role,
        "college": college,
        "link_hash": _digest(token),
        "link_until": now + LINK_KEEP,
        "invited_at": now,
    }
    try:
        with store.engine.begin() as conn:
            admin_id = int(conn.execute(insert(ACCOUNT).values(**values).returning(ACCOUNT.c.id)).scalar_one())
    except IntegrityError as error:
        raise EmailTaken from error
    return admin_id, token


def renew_link(admin_id: int) -> str:
    """링크를 새로 만든다. 전에 준 링크는 더 쓸 수 없다. 지금 비밀번호는 새로 정할 때까지 그대로 쓸 수 있다."""
    now, token = _now(), secrets.token_urlsafe(32)
    values = {"link_hash": _digest(token), "link_until": now + LINK_KEEP, "invited_at": now}
    with store.engine.begin() as conn:
        conn.execute(update(ACCOUNT).where(ACCOUNT.c.id == admin_id).values(**values))
    return token


def give_password(admin_id: int) -> str:
    """비밀번호를 무작위 hex로 정하고 돌려준다. 값은 이때만 알 수 있다. 전에 준 링크와 로그인은 모두 풀린다."""
    password = secrets.token_hex(16)
    hashed = hash_password(password)
    with store.engine.begin() as conn:
        done = update(ACCOUNT).where(ACCOUNT.c.id == admin_id)
        done = done.values(password_hash=hashed, link_hash=None, link_until=None)
        email = conn.execute(done.returning(ACCOUNT.c.email)).scalar_one()
        conn.execute(delete(SESSION).where(SESSION.c.admin_id == admin_id))
        conn.execute(delete(ATTEMPT).where(ATTEMPT.c.email == email))
    return password


def change(admin_id: int, role: Role, college: str | None) -> None:
    with store.engine.begin() as conn:
        conn.execute(update(ACCOUNT).where(ACCOUNT.c.id == admin_id).values(role=role, college=college))


def remove(admin_id: int) -> None:
    """계정을 지운다. 로그인해 있던 브라우저도 함께 풀린다."""
    with store.engine.begin() as conn:
        conn.execute(delete(ACCOUNT).where(ACCOUNT.c.id == admin_id))


# ---------- 비밀번호를 정하는 링크 ----------
def by_link(token: str) -> Admin | None:
    usable = (ACCOUNT.c.link_hash == _digest(token)) & (ACCOUNT.c.link_until > _now())
    with store.engine.connect() as conn:
        row = conn.execute(select(ACCOUNT).where(usable)).mappings().first()
    return _admin(row) if row else None


def set_password(token: str, password: str) -> str:
    """링크로 비밀번호를 정하고 바로 로그인한다. 링크는 한 번만 쓸 수 있고, 다른 브라우저의 로그인은 풀린다."""
    if by_link(token) is None:  # 해시는 오래 걸리므로 링크부터 본다
        raise LinkInvalid
    with _seat():
        hashed = hash_password(password)
    now = _now()
    usable = (ACCOUNT.c.link_hash == _digest(token)) & (ACCOUNT.c.link_until > now)
    with store.engine.begin() as conn:
        done = update(ACCOUNT).where(usable).values(password_hash=hashed, link_hash=None, link_until=None)
        row = conn.execute(done.returning(ACCOUNT.c.id, ACCOUNT.c.email)).first()
        if row is None:
            raise LinkInvalid
        conn.execute(delete(SESSION).where(SESSION.c.admin_id == row.id))
        conn.execute(delete(ATTEMPT).where(ATTEMPT.c.email == row.email))
        return _open_session(conn, row.id, now)
