"""시간표 화면 (시안 5a 내 시간표, 5a-1 빈 시간표, 5e 강의 찾기, 5f 분반 고르기).

개설 강의는 수집해 둔 lecture 테이블에서 읽는다. 시간표에는 학생이 직접 담은 분반만 들어간다.
"""

from typing import Annotated, Any

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel

from app.api.deps import CatalogDep, PlannedDep
from app.api.sharing import my_view
from app.catalog import Catalog, norm
from app.models import Student
from app.rules import timetable as rules
from app.rules.progress import calendar_term_index, term_index
from app.store import store

router = APIRouter(prefix="/api/timetable")
PAGE = 40  # 강의 찾기에서 한 번에 주는 과목 수


def _tracks(student: Student) -> list[str | None]:
    return [student.program.track1, student.program.track2]


def pick_term(student: Student, term: str | None) -> tuple[str, list[str]]:
    """볼 학기와, 고를 수 있는 학기들. 안 주면 지금 학기, 그 학기의 강의가 아직 없으면 가장 최근 학기다."""
    terms = store.lecture_terms()
    if term is None:
        mine = f"{student.calendar_year}-{student.calendar_term}"
        return (mine if mine in terms or not terms else terms[0]), terms
    if term not in terms:
        raise HTTPException(status_code=404, detail="강의시간표가 없는 학기예요.")
    return term, terms


def taken_sections(student: Student, term: str) -> list[dict[str, Any]]:
    ids = store.timetable_ids(student.id, term)
    return store.lectures(term, ids) if ids else []


def timetable_view(student: Student, term: str, terms: list[str]) -> dict[str, Any]:
    """내 시간표: 담은 분반과 그 시간."""
    tracks = _tracks(student)
    sections = []
    for row in taken_sections(student, term):
        unit = rules.unit_for(row["units"], tracks) if row["units"] else None
        sections.append(
            {
                **{k: row[k] for k in ("id", "code", "section", "name", "professor", "times", "method", "closed")},
                "credits": unit["credits"] if unit else None,
            }
        )
    return {
        "term": term,
        "label": rules.term_label(term),
        "terms": [{"term": t, "label": rules.term_label(t)} for t in terms],
        "sections": sections,
        "credits": sum(s["credits"] or 0 for s in sections),
    }


@router.get("")
def my_timetable(student: PlannedDep, term: str | None = None) -> dict[str, Any]:
    """5a 내 시간표. 담은 것이 없으면 sections가 비어 있다 (5a-1)."""
    term, terms = pick_term(student, term)
    return timetable_view(student, term, terms)


def term_position(student: Student, term: str) -> int:
    """그 학기("2026-2")가 학생의 몇 번째 학기인지 (1학년 1학기가 0)."""
    year, half = (int(x) for x in term.split("-"))
    return calendar_term_index(student, year, half)


def roadmap_courses(student: Student, catalog: Catalog, term: str) -> list[dict[str, Any]] | None:
    """로드맵에서 그 학기에 놓인 과목 (코드가 있는 것만). 확정 로드맵이 없으면 None."""
    view = my_view(student, catalog)
    if view is None:
        return None
    index = term_position(student, term)
    for y in view["years"]:
        for t in y["terms"]:
            if term_index(t["year"], t["term"]) == index:
                return [it for it in t["items"] if it.get("code") and it.get("credits") is not None]
    return []


def _filters(student: Student, catalog: Catalog, rows: list[dict[str, Any]]) -> dict[str, Any]:
    """강의 찾기의 트랙 필터: 로드맵에 담은 과목, 내 트랙, 교양, 그리고 그 학기에 강의가 열린 모든 트랙·전공.

    트랙은 학생의 소속으로 줄이지 않고 수집한 강의시간표에 나온 것을 모두 준다 (다른 학부의 강의도 들을 수 있다).
    우리 편성표에 있는 트랙은 단과대로 묶고, 없는 전공(옛 학과, 연계전공 등)은 "그 밖의 전공"으로 묶는다.
    """
    mine = [t for t in _tracks(student) if t]
    tracks: list[dict[str, Any]] = [{"id": "roadmap", "name": "로드맵에 담은 과목", "tag": None, "group": None}]
    tracks += [{"id": u, "name": catalog.unit_name(u), "tag": f"{n}트랙", "group": None} for n, u in enumerate(mine, 1)]
    found: dict[str, dict[str, Any]] = {}
    for row in rows:
        for unit in row["units"]:
            key = unit["unit_id"] or unit["major_name"]
            if key in found or key in mine:
                continue
            if unit["major_name"] in rules.LIBERAL:
                found[key] = {"id": key, "name": unit["major_name"], "tag": None, "group": "교양"}
            elif unit["unit_id"]:
                college = catalog.units[unit["unit_id"]]["college"]
                found[key] = {"id": key, "name": catalog.unit_name(unit["unit_id"]), "tag": None, "group": college}
            else:
                found[key] = {"id": key, "name": unit["major_name"], "tag": None, "group": rules.OTHER_MAJORS}
    tracks += sorted(found.values(), key=lambda t: (rules.group_order(t["group"]), t["name"]))
    return {"tracks": tracks, "groups": list(dict.fromkeys(rules.GROUPS.values()))}


@router.get("/lectures")
def lectures(
    student: PlannedDep,
    catalog: CatalogDep,
    term: str | None = None,
    q: str = "",
    track: str | None = None,
    grades: Annotated[list[int] | None, Query()] = None,
    groups: Annotated[list[str] | None, Query()] = None,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> dict[str, Any]:
    """5e 강의 찾기: 과목으로 묶은 그 학기의 강의. 필터가 없으면 모든 과목이 가나다순으로 나온다."""
    term, _ = pick_term(student, term)
    tracks = _tracks(student)
    taken = taken_sections(student, term)
    mine = {row["code"]: row for row in taken}
    wanted = None
    if track == "roadmap":
        wanted = {it["code"] for it in roadmap_courses(student, catalog, term) or []}
    key = norm(q).lower()

    courses: dict[str, dict[str, Any]] = {}
    rows = store.lectures(term)
    picked = store.picked_counts(student.id, term)
    for row in rows:
        if not row["units"]:
            continue
        unit: dict[str, Any] | None
        if track in (None, "roadmap"):
            unit = rules.unit_for(row["units"], tracks)
        else:
            unit = next((u for u in row["units"] if track in (u["unit_id"], u["major_name"])), None)
        if unit is None or (wanted is not None and row["code"] not in wanted):
            continue
        course = courses.setdefault(
            row["code"],
            {
                "code": row["code"],
                "name": row["name"],
                "grade": unit["grade"],
                "category": unit["category"],
                "credits": unit["credits"],
                "sections": [],
            },
        )
        clash = next(
            (
                {"name": other["name"], "day": mine_time["day"]}
                for other in taken
                if other["code"] != row["code"]
                for mine_time in other["times"]
                if rules.overlaps(row["times"], [mine_time])
            ),
            None,
        )
        course["sections"].append(
            {
                **{k: row[k] for k in ("id", "section", "professor", "times", "method")},
                "cross": rules.crossed(row, student.day_night),
                "picked": picked.get(row["id"], 0),
                "clash": clash,
                "taken": row["code"] in mine and mine[row["code"]]["id"] == row["id"],
            }
        )

    def keep(course: dict[str, Any]) -> bool:
        if grades and course["grade"] not in (0, *grades):
            return False
        if groups and rules.GROUPS.get(course["category"]) not in groups:
            return False
        if key:
            texts = [course["name"], course["code"], *(s["professor"] for s in course["sections"])]
            return any(key in norm(text).lower() for text in texts)
        return True

    found = sorted(
        (c for c in courses.values() if keep(c)), key=lambda c: (not "가" <= c["name"][:1] <= "힣", c["name"])
    )
    page = found[offset : offset + PAGE]
    for course in page:
        open_ = [s for s in course["sections"] if not s["cross"]]
        course["taken"] = mine[course["code"]]["section"] if course["code"] in mine else None
        # 고를 수 있는 분반이 모두 겹치면 과목 줄에서 미리 알린다
        course["clash"] = (
            open_[0]["clash"] if open_ and not course["taken"] and all(s["clash"] for s in open_) else None
        )
    return {
        "term": term,
        "total": len(found),
        "next": offset + PAGE if offset + PAGE < len(found) else None,
        "courses": page,
        "filters": _filters(student, catalog, rows),
    }


class SectionIn(BaseModel):
    term: str
    lecture_id: int


@router.post("/sections")
def add_section(body: SectionIn, student: PlannedDep) -> dict[str, Any]:
    """분반을 시간표에 담는다. 같은 과목의 다른 분반이 있으면 바꾼다 (5f)."""
    term, terms = pick_term(student, body.term)
    rows = store.lectures(term, [body.lecture_id])
    if not rows:
        raise HTTPException(status_code=404, detail="그 분반을 찾지 못했어요.")
    row = rows[0]
    if row["closed"]:
        raise HTTPException(status_code=409, detail="폐강된 분반이에요.")
    others = [t for t in taken_sections(student, term) if t["code"] != row["code"]]
    other = rules.clash(row, others)
    if other:
        raise HTTPException(status_code=409, detail=f"{rules.with_gwa(other['name'])} 겹쳐요.")
    store.set_timetable(student.id, term, [*(o["id"] for o in others), row["id"]])
    return timetable_view(student, term, terms)


@router.post("/sections/remove")
def remove_section(body: SectionIn, student: PlannedDep) -> dict[str, Any]:
    """분반을 시간표에서 뺀다."""
    term, terms = pick_term(student, body.term)
    left = [i for i in store.timetable_ids(student.id, term) if i != body.lecture_id]
    store.set_timetable(student.id, term, left)
    return timetable_view(student, term, terms)


class ImportIn(BaseModel):
    term: str


@router.post("/import")
def import_roadmap(body: ImportIn, student: PlannedDep, catalog: CatalogDep) -> dict[str, Any]:
    """5a-1 로드맵에서 불러오기: 로드맵의 그 학기 과목마다, 겹치지 않는 첫 분반을 담는다.

    돌려주는 added는 담은 과목 수, missed는 열리지 않았거나 겹쳐서 담지 못한 과목의 이름이다.
    """
    term, terms = pick_term(student, body.term)
    items = roadmap_courses(student, catalog, term)
    if items is None:
        raise HTTPException(status_code=409, detail="확정 로드맵이 없어요.")
    by_code: dict[str, list[dict[str, Any]]] = {}
    for row in store.lectures(term):
        by_code.setdefault(row["code"], []).append(row)
    taken = taken_sections(student, term)
    have = {t["code"] for t in taken}
    added, missed = 0, []
    for item in items:
        if item["code"] in have:
            continue
        section = rules.pick_section(by_code.get(item["code"], []), taken, student.day_night)
        if section is None:
            missed.append(item["name"])
            continue
        taken.append(section)
        have.add(item["code"])
        added += 1
    if added:
        store.set_timetable(student.id, term, [t["id"] for t in taken])
    return {**timetable_view(student, term, terms), "added": added, "missed": missed}
