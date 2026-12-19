"""시간표 추천 (시안 5g 추천 옵션, 5i 추천 결과). 규칙은 app/rules/timetable_recommend.py에 있다."""

from typing import Any

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from app.api.deps import CatalogDep, PlannedDep
from app.api.timetable import _roadmap_courses, _term, _view
from app.models import Student
from app.rules import timetable as rules
from app.rules import timetable_recommend as recommender
from app.rules.credit_cap import term_cap
from app.rules.progress import term_index
from app.store import store

router = APIRouter(prefix="/api/timetable/recommend")


def _index(student: Student, term: str) -> int:
    """그 학기가 학생의 몇 번째 학기인지 (1학년 1학기가 0)."""
    year, half = (int(x) for x in term.split("-"))
    return term_index(student.year, student.term) + (year - student.calendar_year) * 2 + (half - student.calendar_term)


@router.get("")
def options(student: PlannedDep, catalog: CatalogDep, term: str | None = None) -> dict[str, Any]:
    """5g 추천 옵션에 보여줄 것: 최대 학점과, 꼭 넣을 과목으로 고를 수 있는 로드맵의 그 학기 과목."""
    term, _ = _term(student, term)
    index = _index(student, term)
    open_codes = {row["code"] for row in store.lectures(term)}
    planned = _roadmap_courses(student, catalog, term) or []
    return {
        "term": term,
        "label": rules.term_label(term),
        "year": index // 2 + 1,
        "semester": index % 2 + 1,
        # base보다 max가 크면 직전 학기 성적으로 3학점을 더 들을 수 있는 학기다
        "cap": {"max": term_cap(student, catalog, index), "base": catalog.rules["common"]["max_credits_per_term"]},
        "courses": [
            {k: it.get(k) for k in ("code", "name", "credits", "tag")} for it in planned if it["code"] in open_codes
        ],
    }


class Blocked(BaseModel):
    day: int = Field(ge=0, le=6)
    start: int = Field(ge=0, le=1440)
    end: int = Field(ge=0, le=1440)


class RecommendIn(BaseModel):
    term: str
    cap: int = Field(ge=1, le=24)
    must: list[str] = Field(default_factory=list, max_length=12)
    fill: bool = True
    blocked: list[Blocked] = Field(default_factory=list, max_length=200)
    online: bool = True


@router.post("")
def recommend(body: RecommendIn, student: PlannedDep, catalog: CatalogDep) -> dict[str, Any]:
    """5i 추천 결과: 순위대로 놓은 시간표들. 조건에 맞는 것이 없으면 results가 비어 있다 (5i-2)."""
    term, _ = _term(student, body.term)
    cap = min(body.cap, term_cap(student, catalog, _index(student, term)))
    option = recommender.Options(
        cap=cap,
        must=body.must,
        fill=body.fill,
        blocked=[b.model_dump() for b in body.blocked],
        online=body.online,
    )
    need = recommender.needs(student, catalog, term)
    courses, missed = recommender.candidates(student, catalog, store.lectures(term), need, option)
    # 꼭 넣을 과목 가운데 넣을 수 있는 분반이 없는 것이 있으면 조건을 맞출 수 없다
    results = [] if missed else recommender.recommend(courses, need, option)
    return {"term": term, "label": rules.term_label(term), "results": results}


class TakeIn(BaseModel):
    term: str
    lecture_ids: list[int] = Field(min_length=1, max_length=20)


@router.post("/take")
def take(body: TakeIn, student: PlannedDep) -> dict[str, Any]:
    """추천받은 시간표를 담는다. 그 학기 시간표를 이것으로 통째로 바꾼다."""
    term, terms = _term(student, body.term)
    rows = store.lectures(term, body.lecture_ids)
    if len(rows) != len(set(body.lecture_ids)) or any(row["closed"] for row in rows):
        raise HTTPException(status_code=409, detail="담을 수 없는 분반이 있어요. 추천을 다시 받아 주세요.")
    if len({row["code"] for row in rows}) != len(rows):
        raise HTTPException(status_code=409, detail="같은 과목의 분반이 둘 들어 있어요.")
    for i, row in enumerate(rows):
        for other in rows[i + 1 :]:
            if rules.overlaps(row["times"], other["times"]):
                raise HTTPException(status_code=409, detail=f"{rules.with_gwa(other['name'])} 겹쳐요.")
    store.set_timetable(student.id, term, [row["id"] for row in rows])
    return _view(student, term, terms)
