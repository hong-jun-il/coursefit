"""졸업요건 (시안 A1): 학번별 공통 요건과 학부별 요건(트랙 졸업 인증).

둘 다 "작성 중"으로 저장해 두었다가 "적용하기"를 눌러야 학생에게 쓰인다.
공통 요건은 전체 관리자만 고친다. 단과대 관리자는 공통 요건을 보기만 하고, 맡은 단과대의 트랙만 고친다.
고치는 요청에는 화면이 읽은 version을 함께 보낸다. 그 뒤에 다른 관리자가 저장했으면 409가 간다 (app/main.py).
"""

from datetime import datetime
from typing import Annotated, Any

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field

from app import people, standards
from app.admin import Admin
from app.api.admin.deps import allow, colleges, own_unit
from app.api.deps import CatalogDep
from app.catalog import Catalog
from app.rules import standards as rules
from app.rules.standards import Certification, Graduation
from app.rules.stats import shown
from app.store import KST

router = APIRouter()
EditorDep = Annotated[Admin, allow("graduation")]
SeenQuery = Annotated[int, Query(alias="version", ge=0)]  # 화면이 읽은 version
NO_LOG = HTTPException(status_code=404, detail="이 이력으로는 되돌릴 수 없어요.")


class RestoreIn(BaseModel):
    id: int


# ---------- 트랙 고르기 ----------
def unit_groups(me: Admin, catalog: Catalog) -> list[dict[str, Any]]:
    """단과대 → 학부 → 트랙. 단과대 관리자에게는 맡은 단과대만 준다. 학부가 없는 학과는 단과대의 이름으로 묶는다."""
    out = []
    for college in [me.college] if me.college else colleges(catalog):
        divisions: dict[str, list[dict[str, str]]] = {}
        for unit in catalog.units.values():
            if unit["college"] == college and unit["selectable"]:
                name = unit["division"] or college
                divisions.setdefault(name, []).append({"id": unit["id"], "name": unit["name"]})
        out.append({"name": college, "divisions": [{"name": n, "units": units} for n, units in divisions.items()]})
    return out


@router.get("/units")
def units(me: EditorDep, catalog: CatalogDep) -> dict[str, Any]:
    """여러 화면의 고르는 칸이 함께 쓰는 단과대·학부·트랙의 목록."""
    return {"colleges": unit_groups(me, catalog)}


# ---------- 공통 요건 ----------
# 공통 요건을 고치는 것은 계정을 다루는 것처럼 전체 관리자만 한다
MasterDep = Annotated[Admin, allow("accounts")]


def _graduation() -> dict[int, standards.State]:
    return {int(key): state for key, state in sorted(standards.every("graduation").items())}


@router.get("/graduation")
def graduation(me: EditorDep) -> dict[str, Any]:
    """학번 묶음마다의 기준, 오래된 학번부터."""
    found, people_of = _graduation(), people.by_cohort()
    starts = sorted(found)
    out = []
    for i, first in enumerate(starts):
        last = starts[i + 1] - 1 if i + 1 < len(starts) else None
        students = sum(n for c, n in people_of.items() if c >= first and (last is None or c <= last))
        out.append(
            {
                "cohort_from": first,
                "cohort_to": last,  # 비어 있으면 "이후"
                "students": shown(students),
                "active": found[first].active,
                "draft": found[first].draft,
                "version": found[first].version,
            }
        )
    return {"editable": me.role == "all", "standards": out}


class CohortIn(BaseModel):
    cohort_from: int = Field(ge=2000)


@router.post("/graduation")
def add_graduation(body: CohortIn, _: MasterDep) -> dict[str, bool]:
    """그 학번부터의 기준을 새로 만든다. 지금 그 학번에 쓰는 기준을 그대로 옮겨 놓고 고치게 한다."""
    found, first = _graduation(), body.cohort_from
    if first > datetime.now(KST).year + 2:
        raise HTTPException(status_code=422, detail="기준은 내후년 학번까지 만들 수 있어요.")
    if first in found:
        raise HTTPException(status_code=409, detail="이미 기준이 있는 학번이에요.")
    before = [state for start, state in found.items() if start < first]
    data = (before[-1].active or before[-1].draft) if before else Graduation().model_dump(mode="json")
    # 만들었다가 지운 학번이면 그 자리에 다시 넣는다
    standards.save_draft("graduation", str(first), data, standards.get("graduation", str(first)).version)
    return {"ok": True}


def _known(cohort: int) -> standards.State:
    state = _graduation().get(cohort)
    if state is None:
        raise HTTPException(status_code=404, detail="없는 기준이에요.")
    return state


@router.put("/graduation/{cohort}")
def save_graduation(cohort: int, body: Graduation, _: MasterDep, seen: SeenQuery) -> dict[str, bool]:
    """임시 저장. 빈칸이 있어도 된다."""
    _known(cohort)
    standards.save_draft("graduation", str(cohort), body.model_dump(mode="json"), seen)
    return {"ok": True}


@router.post("/graduation/{cohort}/apply")
def apply_graduation(cohort: int, body: Graduation, me: MasterDep, seen: SeenQuery) -> dict[str, bool]:
    _known(cohort)
    data = body.model_dump(mode="json")
    problem = rules.graduation_problem(data)
    if problem:
        raise HTTPException(status_code=422, detail=problem)
    standards.apply("graduation", str(cohort), data, me.name, seen)
    return {"ok": True}


@router.post("/graduation/{cohort}/discard")
def discard_graduation(cohort: int, _: MasterDep, seen: SeenQuery) -> dict[str, bool]:
    """작성 중인 것을 버린다. 적용한 적이 없는 기준이면 그 학번 묶음이 사라진다."""
    _known(cohort)
    standards.discard("graduation", str(cohort), seen)
    return {"ok": True}


@router.get("/graduation/history")
def graduation_history(_: EditorDep) -> dict[str, Any]:
    return {"items": standards.history("graduation")}


@router.post("/graduation/{cohort}/restore")
def restore_graduation(cohort: int, body: RestoreIn, me: MasterDep, seen: SeenQuery) -> dict[str, bool]:
    if not standards.restore("graduation", str(cohort), body.id, me.name, seen):
        raise NO_LOG
    return {"ok": True}


# ---------- 학부별 요건 (트랙 졸업 인증) ----------
@router.get("/certification/{unit_id}")
def certification(unit_id: str, me: EditorDep, catalog: CatalogDep) -> dict[str, Any]:
    unit, state = own_unit(me, unit_id, catalog), standards.get("certification", unit_id)
    return {
        "unit": {"id": unit_id, "name": unit["name"], "college": unit["college"]},
        "students": shown(people.of_unit(unit_id)),
        "active": state.active,
        "draft": state.draft,
        "version": state.version,
    }


@router.put("/certification/{unit_id}")
def save_certification(
    unit_id: str, body: Certification, me: EditorDep, catalog: CatalogDep, seen: SeenQuery
) -> dict[str, bool]:
    own_unit(me, unit_id, catalog)
    data = body.model_dump(mode="json")
    problem = rules.certification_problem(data)
    if problem:
        raise HTTPException(status_code=422, detail=problem)
    standards.save_draft("certification", unit_id, data, seen)
    return {"ok": True}


@router.post("/certification/{unit_id}/apply")
def apply_certification(unit_id: str, me: EditorDep, catalog: CatalogDep, seen: SeenQuery) -> dict[str, bool]:
    """작성 중인 것을 학생에게 적용한다."""
    own_unit(me, unit_id, catalog)
    draft = standards.get("certification", unit_id).draft
    if draft is None:
        raise HTTPException(status_code=409, detail="작성 중인 내용이 없어요.")
    standards.apply("certification", unit_id, draft, me.name, seen)
    return {"ok": True}


@router.post("/certification/{unit_id}/discard")
def discard_certification(unit_id: str, me: EditorDep, catalog: CatalogDep, seen: SeenQuery) -> dict[str, bool]:
    own_unit(me, unit_id, catalog)
    standards.discard("certification", unit_id, seen)
    return {"ok": True}


@router.get("/certification/{unit_id}/history")
def certification_history(unit_id: str, me: EditorDep, catalog: CatalogDep) -> dict[str, Any]:
    own_unit(me, unit_id, catalog)
    return {"items": standards.history("certification", unit_id)}


@router.post("/certification/{unit_id}/restore")
def restore_certification(
    unit_id: str, body: RestoreIn, me: EditorDep, catalog: CatalogDep, seen: SeenQuery
) -> dict[str, bool]:
    own_unit(me, unit_id, catalog)
    if not standards.restore("certification", unit_id, body.id, me.name, seen):
        raise NO_LOG
    return {"ok": True}
