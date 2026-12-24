"""관리자가 고친 기준을 DB에 두고, 기준 데이터(Catalog)에 얹는다.

- 파일(data/catalog)의 값이 기본이다. 관리자가 고친 것만 DB에 있고, 있으면 파일보다 먼저 쓴다.
- 졸업요건과 졸업 인증은 "임시 저장"과 "적용 중"을 나눈다. 임시 저장한 값은 학생에게 쓰이지 않는다.
  학교 자료를 읽고 정리한 초안(standard_drafts.json)이 처음의 임시 저장한 값이다.
- 추천 과목은 저장하면 바로 적용된다.
- 적용할 때마다 무엇이 바뀌었는지와 그때의 값을 남겨서, 그때로 되돌릴 수 있다. 되돌려도 임시 저장한 값은 그대로 둔다.
- 화면이 읽은 뒤에 다른 관리자가 먼저 저장했으면 저장하지 않는다 (version, Changed).

백엔드가 여러 개 떠 있어도 저장한 쪽은 바로, 다른 쪽은 HOLD초 안에 새 기준을 쓴다.
"""

import json
import time
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, datetime
from functools import cache
from typing import Any, Literal

from pydantic import BaseModel
from sqlalchemy import func, insert, select
from sqlalchemy.dialects.postgresql import insert as pg_insert

from app import db
from app.catalog import DATA, Catalog, get_catalog
from app.rules import standards as rules
from app.rules.standards import Change
from app.store import store

STANDARD, LOG = db.standard, db.standard_log
Kind = Literal["graduation", "certification", "curriculum"]
HOLD = 5.0  # 읽어 둔 기준을 다시 확인하지 않고 쓰는 시간(초)
SHOWN = 200  # 보여줄 이력의 수


class Changed(Exception):
    """화면이 읽은 뒤에 다른 관리자가 먼저 저장했다."""


@dataclass(frozen=True)
class State:
    """한 기준의 지금 값. 적용한 적이 없으면 active가, 임시 저장한 것이 없으면 draft가 비어 있다."""

    active: Any
    draft: Any
    version: int = 0  # 저장한 횟수. 아무도 손대지 않았으면 0


# ---------- 파일의 값 ----------
@cache
def _drafts() -> dict[str, dict[str, Any]]:
    """학교 자료를 읽고 정리한 초안. 이미 적용 중인 값과 같은 것은 뺀다."""
    raw = json.loads((DATA / "catalog" / "standard_drafts.json").read_text())
    models: dict[str, type[BaseModel]] = {"graduation": rules.Graduation, "certification": rules.Certification}
    values = {
        "graduation": {key: row["data"] for key, row in raw["graduation"].items()},
        "certification": {
            key: {part: row[part] for part in ("required", "optional", "min")}
            for key, row in raw["certification"].items()
        },
    }
    out: dict[str, dict[str, Any]] = {"curriculum": {}}
    for kind, model in models.items():
        clean = {key: model.model_validate(value).model_dump(mode="json") for key, value in values[kind].items()}
        out[kind] = {key: value for key, value in clean.items() if value != _file_active(kind, key)}
    return out


def _file_active(kind: str, key: str) -> Any:
    catalog = get_catalog()
    if kind == "graduation":
        return catalog.graduation.get(int(key))
    if kind == "certification":
        entry = catalog.track_certification.get(key)
        return rules.certification_from_file(entry) if entry and entry["options"] else None
    return None


def _file_keys(kind: str) -> set[str]:
    catalog = get_catalog()
    files = {"graduation": map(str, catalog.graduation), "certification": catalog.track_certification}
    return {*files.get(kind, ()), *_drafts()[kind]}


# ---------- 읽기 ----------
def _state(kind: str, key: str, row: Any) -> State:
    """DB의 값과 파일의 값을 합친다. 적용한 적이 없으면 파일의 값이, 손댄 적이 없으면 파일의 초안이 쓰인다."""
    if row is None:
        return State(_file_active(kind, key), _drafts()[kind].get(key))
    return State(row.active if row.active is not None else _file_active(kind, key), row.draft, row.version)


def get(kind: Kind, key: str) -> State:
    with store.engine.connect() as conn:
        row = conn.execute(select(STANDARD).where((STANDARD.c.kind == kind) & (STANDARD.c.key == key))).first()
    return _state(kind, key, row)


def every(kind: Kind) -> dict[str, State]:
    """그 종류의 기준 전부. 파일의 것과 관리자가 고친 것을 합친다."""
    with store.engine.connect() as conn:
        rows = {r.key: r for r in conn.execute(select(STANDARD).where(STANDARD.c.kind == kind))}
    states = {key: _state(kind, key, rows.get(key)) for key in _file_keys(kind) | set(rows)}
    return {key: state for key, state in states.items() if state.active or state.draft}


# ---------- 쓰기 ----------
CHANGES: dict[str, Callable[[Any, Any], list[Change]]] = {
    "graduation": rules.graduation_changes,
    "certification": rules.certification_changes,
    "curriculum": lambda old, new: rules.plan_changes(old or [], new),
}


def _put(conn: Any, kind: str, key: str, seen: int, **values: Any) -> None:
    """준 칸만 바꾼다. 임시 저장한 값만 저장할 때는 적용 중인 값을 건드리지 않는다.

    seen은 화면이 읽었을 때의 version이다. 그 뒤에 누가 저장했으면 아무것도 바꾸지 않고 Changed를 낸다.
    """
    query = pg_insert(STANDARD).values(kind=kind, key=key, version=1, **values)
    query = query.on_conflict_do_update(
        index_elements=["kind", "key"],
        set_={**values, "version": STANDARD.c.version + 1},
        where=STANDARD.c.version == seen,
    )
    if conn.execute(query.returning(STANDARD.c.version)).first() is None:
        raise Changed


def save_draft(kind: Kind, key: str, data: Any, seen: int) -> None:
    """임시 저장한 값을 저장한다. 학생에게는 아직 쓰이지 않는다."""
    same = data == get(kind, key).active
    with store.engine.begin() as conn:
        _put(conn, kind, key, seen, draft=None if same else data)


def discard(kind: Kind, key: str, seen: int) -> None:
    """임시 저장한 값을 버린다."""
    with store.engine.begin() as conn:
        _put(conn, kind, key, seen, draft=None)


def apply(kind: Kind, key: str, data: Any, admin_name: str, seen: int, draft: Any = None) -> None:
    """학생에게 적용하고 이력을 남긴다. 적용 중인 값과 같으면 이력을 남기지 않는다."""
    changes = CHANGES[kind](get(kind, key).active, data)
    with store.engine.begin() as conn:
        _put(conn, kind, key, seen, active=data, draft=draft)
        if changes:
            values = {"kind": kind, "key": key, "changes": changes, "data": data, "admin_name": admin_name}
            conn.execute(insert(LOG).values(**values, created_at=datetime.now(UTC)))
    forget()


# ---------- 이력 ----------
def history(kind: Kind, key: str | None = None) -> list[dict[str, Any]]:
    """바꾼 이력, 최근 것부터. 파일에 있던 처음 값으로도 되돌릴 수 있게 맨 뒤에 붙인다 (번호가 0이다)."""
    query = select(LOG).where(LOG.c.kind == kind).order_by(LOG.c.id.desc()).limit(SHOWN)
    if key is not None:
        query = query.where(LOG.c.key == key)
    with store.engine.connect() as conn:
        rows = [dict(r) for r in conn.execute(query).mappings()]
    latest: dict[str, int] = {}
    for row in rows:
        latest.setdefault(row["key"], row["id"])
    out = [
        {
            "id": row["id"],
            "key": row["key"],
            "at": row["created_at"].isoformat(),
            "admin": row["admin_name"],
            "changes": row["changes"],
            "current": latest[row["key"]] == row["id"],
        }
        for row in rows
    ]
    for changed in latest:
        if _file_active(kind, changed) is not None:
            out.append({"id": 0, "key": changed, "at": None, "admin": None, "changes": [], "current": False})
    return out


def restore(kind: Kind, key: str, log_id: int, admin_name: str, seen: int) -> bool:
    """이력에 남은 값으로 되돌린다. 임시 저장한 값은 그대로 둔다. 없는 이력이면 False."""
    if log_id == 0:
        data = _file_active(kind, key)
    else:
        mine = (LOG.c.id == log_id) & (LOG.c.kind == kind) & (LOG.c.key == key)
        with store.engine.connect() as conn:
            data = conn.execute(select(LOG.c.data).where(mine)).scalar()
    if data is None:
        return False
    draft = get(kind, key).draft
    apply(kind, key, data, admin_name, seen, draft=None if draft == data else draft)
    return True


# ---------- 기준 데이터에 얹기 ----------
_held: tuple[float, Any, Catalog] | None = None  # (확인한 때, DB의 상태, 얹은 기준 데이터)


def forget() -> None:
    """읽어 둔 기준을 버린다. 다음 요청이 DB에서 다시 읽는다."""
    global _held
    _held = None


def current_catalog() -> Catalog:
    """학생을 판정할 때 쓰는 기준 데이터. 파일의 값에 관리자가 적용한 것을 얹었다."""
    global _held
    held, now = _held, time.monotonic()
    if held and now < held[0] + HOLD:
        return held[2]
    with store.engine.connect() as conn:
        stamp = conn.execute(select(func.sum(STANDARD.c.version))).scalar()  # 어느 것이든 저장하면 달라진다
        if held and held[1] == stamp:
            catalog = held[2]
        else:
            rows = conn.execute(select(STANDARD.c.kind, STANDARD.c.key, STANDARD.c.active)).all()
            catalog = _overlay([(r.kind, r.key, r.active) for r in rows if r.active is not None])
    _held = (now, stamp, catalog)
    return catalog


def _overlay(rows: list[tuple[str, str, Any]]) -> Catalog:
    base = get_catalog()
    plans = {}
    for kind, key, active in rows:
        if kind == "curriculum":
            unit_id, cohort = key.rsplit(":", 1)
            plans[unit_id, int(cohort)] = active
    return base.with_standards(
        graduation={**base.graduation, **{int(key): active for kind, key, active in rows if kind == "graduation"}},
        certifications={key: active for kind, key, active in rows if kind == "certification"},
        plans=plans,
    )
