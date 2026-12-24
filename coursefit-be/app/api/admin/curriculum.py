"""교육과정 (시안 A2): 학번마다, 트랙의 과목을 학년·학기에 필수나 추천으로 놓는다.

저장하면 그 학번 학생의 로드맵을 새로 만들 때 쓰인다 (app/rules/draft.py). 이미 만든 로드맵은 바꾸지 않는다.
"""

from datetime import datetime
from typing import Annotated, Any

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field

from app import people, standards
from app.admin import Admin
from app.api.admin.deps import CatalogDep, allow, own_unit
from app.api.admin.standards import NO_LOG, RestoreIn, SeenQuery
from app.catalog import Catalog
from app.rules import course_plan
from app.rules.standards import PlanItem, plan_changes, plan_key
from app.rules.stats import shown
from app.store import KST, store

router = APIRouter(prefix="/curriculum")
PlannerDep = Annotated[Admin, allow("curriculum")]
CohortQuery = Annotated[int, Query(ge=2000, le=2100)]
YEARS_BACK = 5  # 고를 수 있는 학번: 다음 해 입학생부터 이만큼 전까지


def _cohorts() -> list[int]:
    newest = datetime.now(KST).year + 1
    return list(range(newest, newest - YEARS_BACK - 2, -1))


def _key(unit_id: str, cohort: int) -> str:
    return f"{unit_id}:{cohort}"


def _opened() -> tuple[course_plan.Opened, course_plan.Years]:
    """1학기와 2학기마다, 가장 최근에 열린 과목과 그 해."""
    opened: course_plan.Opened = {}
    years: course_plan.Years = {}
    for term in store.lecture_terms():
        year, half = map(int, term.split("-"))
        if half not in opened:
            opened[half], years[half] = course_plan.offered(store.lectures(term)), year
    return opened, years


def _before(unit_id: str, cohort: int) -> dict[str, Any] | None:
    """그 전 학번의 추천 과목 가운데 가장 가까운 것. "2026학년도 복사"에 쓴다."""
    saved = {
        int(key.rsplit(":", 1)[1]): s.active
        for key, s in standards.every("curriculum").items()
        if key.startswith(f"{unit_id}:") and s.active
    }
    earlier = [year for year in saved if year < cohort]
    return {"cohort": max(earlier), "items": saved[max(earlier)]} if earlier else None


@router.get("/{unit_id}")
def curriculum(unit_id: str, cohort: CohortQuery, me: PlannerDep, catalog: CatalogDep) -> dict[str, Any]:
    unit, listed, (opened, years) = own_unit(me, unit_id, catalog), catalog.for_cohort(cohort), _opened()
    saved = standards.get("curriculum", _key(unit_id, cohort))
    return {
        "unit": {"id": unit_id, "name": unit["name"], "college": unit["college"]},
        "cohort": cohort,
        "cohorts": _cohorts(),
        "items": saved.active or [],
        "version": saved.version,
        "courses": course_plan.courses(unit_id, listed, opened, years),
        # 아직 놓은 과목이 없을 때 한 번에 채우는 것
        "before": _before(unit_id, cohort),
        "by_curriculum": course_plan.by_curriculum(unit_id, cohort, listed, opened, years),
    }


class PlanIn(BaseModel):
    items: list[PlanItem] = Field(max_length=150)


def _clean(body: PlanIn, unit_id: str, catalog: Catalog) -> list[dict[str, Any]]:
    items = [i.model_dump() for i in body.items]
    missing = course_plan.unknown(items, unit_id, catalog)
    if missing:
        raise HTTPException(status_code=422, detail=f"{', '.join(missing[:3])} 과목이 편성표에 없어요.")
    if len({plan_key(i) for i in items}) != len(items):
        raise HTTPException(status_code=422, detail="같은 과목이 두 번 들어 있어요.")
    return sorted(items, key=lambda i: (i["year"], i["term"]))


@router.post("/{unit_id}/preview")
def preview(unit_id: str, cohort: CohortQuery, body: PlanIn, me: PlannerDep, catalog: CatalogDep) -> dict[str, Any]:
    """저장하기 전에 보여줄 것: 무엇이 바뀌는지와, 이 추천을 쓰게 될 학생의 수."""
    own_unit(me, unit_id, catalog)
    saved = standards.get("curriculum", _key(unit_id, cohort)).active
    return {
        "changes": plan_changes(saved or [], _clean(body, unit_id, catalog.for_cohort(cohort))),
        "students": shown(people.of_unit(unit_id, cohort)),
    }


@router.put("/{unit_id}")
def save(
    unit_id: str, cohort: CohortQuery, body: PlanIn, me: PlannerDep, catalog: CatalogDep, seen: SeenQuery
) -> dict[str, bool]:
    own_unit(me, unit_id, catalog)
    standards.apply(
        "curriculum", _key(unit_id, cohort), _clean(body, unit_id, catalog.for_cohort(cohort)), me.name, seen
    )
    return {"ok": True}


@router.get("/{unit_id}/history")
def history(unit_id: str, cohort: CohortQuery, me: PlannerDep, catalog: CatalogDep) -> dict[str, Any]:
    own_unit(me, unit_id, catalog)
    return {"items": standards.history("curriculum", _key(unit_id, cohort))}


@router.post("/{unit_id}/restore")
def restore(
    unit_id: str, cohort: CohortQuery, body: RestoreIn, me: PlannerDep, catalog: CatalogDep, seen: SeenQuery
) -> dict[str, bool]:
    own_unit(me, unit_id, catalog)
    if not standards.restore("curriculum", _key(unit_id, cohort), body.id, me.name, seen):
        raise NO_LOG
    return {"ok": True}
