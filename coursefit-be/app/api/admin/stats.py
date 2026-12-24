"""학생 통계 (시안 A12): 트랙 조합과 학기별 활동. 수집·이용 동의의 쓰는 곳에 "학과 통계"가 있다."""

from typing import Annotated, Any, Literal

from fastapi import APIRouter, HTTPException, Query, Response
from sqlalchemy import Integer, select, true

from app import db, people, xlsx
from app.admin import Admin
from app.api.admin.demand import NameQuery, download, elements
from app.api.admin.deps import allow
from app.api.admin.standards import unit_groups
from app.api.deps import CatalogDep
from app.catalog import Catalog
from app.rules import stats as rules
from app.store import store

router = APIRouter(prefix="/stats")
ViewerDep = Annotated[Admin, allow("stats")]
Mode = Literal["done", "planned"]  # 한 활동 | 계획한 활동
Lane = Literal["비교과", "자격증", "교외"]
CohortQuery = Annotated[int | None, Query(ge=2000, le=2100)]


def _students(
    me: Admin, catalog: Catalog, cohort: int | None, college: str | None, division: str | None, unit: str | None = None
) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    """고르는 칸의 목록과, 고른 학생. 단과대 관리자는 맡은 단과대의 트랙을 듣는 학생만 센다."""
    if me.college and college not in (None, me.college):
        raise HTTPException(status_code=403, detail="다른 단과대 통계는 볼 수 없어요.")
    everyone = people.rows()
    options = {
        "colleges": unit_groups(me, catalog),
        "cohorts": sorted({r["cohort"] for r in everyone}, reverse=True),
    }
    return options, rules.within(everyone, catalog, cohort, me.college or college, division, unit)


def _rows(mode: Mode) -> list[rules.Row]:
    """활동 줄. 한 활동은 학생이 지난 학기에 했다고 적은 것이고, 계획한 활동은 대표 로드맵에 담은 것이다."""
    road = db.roadmap
    if mode == "done":
        item = elements(road.c.data["items"], "item")
        source, year, term = road.join(item, true()), item.c.value["year"], item.c.value["term"]
    else:
        at = elements(road.c.data["plan"]["terms"], "at")
        item = elements(at.c.value["items"], "item")
        source, year, term = road.join(at, true()).join(item, true()), at.c.value["year"], at.c.value["term"]
    value = item.c.value
    query = (
        select(
            road.c.student_id,
            year.astext.cast(Integer),
            term.astext.cast(Integer),
            value["lane"].astext,
            value["name"].astext,
            value["activity"].astext,
        )
        .select_from(source)
        .where((road.c.kind == ("past" if mode == "done" else "main")) & value["lane"].astext.in_(rules.LANES))
    )
    with store.engine.connect() as conn:
        return [(s, y, t, lane, name, activity) for s, y, t, lane, name, activity in conn.execute(query)]


# ---------- 트랙 조합 ----------
@router.get("/tracks")
def tracks(
    me: ViewerDep,
    catalog: CatalogDep,
    cohort: CohortQuery = None,
    college: NameQuery = None,
    division: NameQuery = None,
) -> dict[str, Any]:
    options, found = _students(me, catalog, cohort, college, division)
    return {**options, **rules.pairs(found, catalog)}


@router.get("/tracks.xlsx")
def tracks_file(
    me: ViewerDep,
    catalog: CatalogDep,
    cohort: CohortQuery = None,
    college: NameQuery = None,
    division: NameQuery = None,
) -> Response:
    data = tracks(me, catalog, cohort, college, division)
    rows: list[list[xlsx.Cell]] = [
        [r["tracks"][0], r["tracks"][1] if len(r["tracks"]) > 1 else None, r["count"], r["percent"]]
        for r in data["items"]
    ]
    return download("학생 통계 트랙 조합", [xlsx.Sheet("트랙 조합", ["트랙", "트랙", "학생", "비율(%)"], rows)])


# ---------- 학기별 활동 ----------
@router.get("/activities")
def activities(
    me: ViewerDep,
    catalog: CatalogDep,
    cohort: CohortQuery = None,
    college: NameQuery = None,
    unit: NameQuery = None,
    lane: Lane | None = None,
    mode: Mode = "done",
) -> dict[str, Any]:
    options, found = _students(me, catalog, cohort, college, None, unit)
    return {**options, "terms": rules.activities(_rows(mode), {r["id"] for r in found}, lane)}


@router.get("/activities.xlsx")
def activities_file(
    me: ViewerDep,
    catalog: CatalogDep,
    cohort: CohortQuery = None,
    college: NameQuery = None,
    unit: NameQuery = None,
    lane: Lane | None = None,
    mode: Mode = "done",
) -> Response:
    data = activities(me, catalog, cohort, college, unit, lane, mode)
    rows: list[list[xlsx.Cell]] = [
        [f"{t['year']}-{t['term']}", i["lane"], i["name"], i["count"]] for t in data["terms"] for i in t["items"]
    ]
    sheet = xlsx.Sheet("지난 활동" if mode == "done" else "계획한 활동", ["학년·학기", "구분", "활동", "학생"], rows)
    return download("학생 통계 학기별 활동", [sheet])


@router.get("/activity")
def activity(
    me: ViewerDep,
    catalog: CatalogDep,
    kind: Lane,
    name: Annotated[str, Query(max_length=200)],
    cohort: CohortQuery = None,
    college: NameQuery = None,
    unit: NameQuery = None,
    mode: Mode = "done",
) -> dict[str, Any]:
    """활동 하나를 눌렀을 때 (시안 A12-2)."""
    _, found = _students(me, catalog, cohort, college, None, unit)
    return rules.activity(_rows(mode), {r["id"]: r for r in found}, kind, name, catalog)
