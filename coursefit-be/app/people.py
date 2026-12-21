"""관리자 화면에서 세는 학생. 학번은 밖으로 보내지 않고 수만 센다.

탈퇴한 학생의 자리와 가상 학생은 빼고 센다. 데모 로그인을 켠 서버(DEMO_LOGIN=on)에서는 scripts/로 넣은
가상 학생("mock-…")도 센다. 둘러보는 사람에게 빈 화면만 보이지 않게 하려는 것이다.
데모 로그인으로 들어온 가상 학생("demo…")은 언제나 뺀다. 누를 때마다 한 명씩 늘어 실제 수를 가린다.
"""

from collections import Counter
from typing import Any

from sqlalchemy import ColumnElement, func, select

from app import db, demo
from app.store import store
from app.withdraw import GONE

STUDENT = db.student
SEEDED = "mock-"  # scripts/로 넣은 가상 학생의 학번이 시작하는 말


def counted() -> ColumnElement[bool]:
    """세어야 할 학생인지."""
    real = (STUDENT.c.id != GONE) & ~STUDENT.c.id.startswith(demo.PREFIX)
    return real if demo.enabled() else real & ~STUDENT.c.id.startswith(SEEDED)


def by_cohort() -> Counter[int]:
    """입학 연도마다 몇 명인지."""
    query = select(STUDENT.c.cohort, func.count()).where(counted()).group_by(STUDENT.c.cohort)
    with store.engine.connect() as conn:
        return Counter({cohort: count for cohort, count in conn.execute(query)})


def of_unit(unit_id: str, cohort: int | None = None) -> int:
    """그 트랙을 1트랙이나 2트랙으로 듣는 학생의 수."""
    mine = counted() & ((STUDENT.c.track1_id == unit_id) | (STUDENT.c.track2_id == unit_id))
    if cohort is not None:
        mine &= STUDENT.c.cohort == cohort
    with store.engine.connect() as conn:
        return conn.execute(select(func.count()).where(mine)).scalar_one()


def rows() -> list[dict[str, Any]]:
    """학생마다 입학 연도, 소속, 학년, 트랙. 학번은 다른 표와 이을 때만 쓴다."""
    cols = [STUDENT.c[k] for k in ("id", "cohort", "admission_unit_id", "year", "track1_id", "track2_id")]
    with store.engine.connect() as conn:
        return [dict(r) for r in conn.execute(select(*cols).where(counted())).mappings()]
