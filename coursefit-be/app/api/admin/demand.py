"""수강 수요 (시안 A3, A3-1): 과목마다 시간표에 담은 학생과 로드맵에 넣은 학생을 세어, 분반이 모자란 과목을 찾는다."""

from collections import Counter
from datetime import datetime
from typing import Annotated, Any
from urllib.parse import quote

from fastapi import APIRouter, HTTPException, Query, Response
from sqlalchemy import Integer, column, func, select, true
from sqlalchemy.dialects.postgresql import JSONB

from app import db, people, xlsx
from app.admin import Admin
from app.api.admin.deps import allow
from app.api.admin.standards import unit_groups
from app.api.deps import CatalogDep
from app.catalog import Catalog
from app.rules import demand as rules
from app.rules.timetable import term_label
from app.store import KST, store

router = APIRouter()
ViewerDep = Annotated[Admin, allow("demand")]
DAYS = "월화수목금토일"
DAY_NIGHT = {"주": "주간", "야": "야간", "합": "주·야간"}  # 종정시의 주야 구분을 풀어 쓴 말


def download(name: str, sheets: list[xlsx.Sheet]) -> Response:
    """엑셀 파일로 내려보낸다."""
    headers = {
        "Content-Disposition": f"attachment; filename*=UTF-8''{quote(name)}.xlsx",
        "Cache-Control": "private, no-store",
    }
    return Response(xlsx.build(sheets), media_type=xlsx.MIME, headers=headers)


def _next_term() -> str:
    """곧 시작할 학기 (1학기는 3월, 2학기는 9월). 강의시간표가 아직 안 나왔어도 로드맵에 넣은 학생은 셀 수 있다."""
    now = datetime.now(KST)
    if now.month <= 2:
        return f"{now.year}-1"
    return f"{now.year}-2" if now.month <= 8 else f"{now.year + 1}-1"


def _terms() -> tuple[list[str], str]:
    """고를 수 있는 학기(최근 것부터)와 처음에 보일 학기. 강의가 나온 가장 늦은 학기를 먼저 보여준다."""
    known = store.lecture_terms()
    terms = sorted({*known, _next_term()}, reverse=True)
    return terms, known[0] if known else terms[0]


def _picks(term: str) -> rules.Picks:
    """분반마다 시간표에 담은 학생."""
    tt, tl, st = db.timetable, db.timetable_lecture, db.student
    query = (
        select(tl.c.lecture_id, st.c.id, st.c.year)
        .join(tt, tt.c.id == tl.c.timetable_id)
        .join(st, st.c.id == tt.c.student_id)
        .where((tt.c.term == term) & people.counted())
    )
    out: rules.Picks = {}
    with store.engine.connect() as conn:
        for lecture_id, student, year in conn.execute(query):
            out.setdefault(lecture_id, []).append((student, year))
    return out


def elements(array: Any, name: str) -> Any:
    """JSON 배열의 원소를 한 줄씩 펼친다. 앞의 표를 볼 수 있게(lateral) 이어 붙인다."""
    return func.jsonb_array_elements(array).table_valued(column("value", JSONB)).lateral(name)


def _plans(term: str) -> rules.Plans:
    """대표 로드맵의 그 학기에 넣은 과목. 로드맵 전체를 읽지 않고 DB에서 그 학기의 과목만 골라 온다."""
    year, half = map(int, term.split("-"))
    road, st = db.roadmap, db.student
    at = elements(road.c.data["plan"]["terms"], "at")
    item = elements(at.c.value["items"], "item")
    query = (
        select(st.c.id, st.c.year, item.c.value["code"].astext, item.c.value["name"].astext)
        .select_from(road.join(st, st.c.id == road.c.student_id).join(at, true()).join(item, true()))
        .where(
            (road.c.kind == "main")
            & (at.c.value["calendar_year"].astext.cast(Integer) == year)
            & (at.c.value["calendar_term"].astext.cast(Integer) == half)
            & (item.c.value["lane"].astext == "교과")
            & people.counted()
        )
    )
    with store.engine.connect() as conn:
        return rules.plans_by_course([(s, y, code, name) for s, y, code, name in conn.execute(query)])


def _scope(me: Admin, catalog: Catalog, division: str | None, unit_id: str | None) -> tuple[Any, str, set[str]]:
    """고르는 칸의 목록, 고른 학부, 그 안에서 볼 트랙."""
    groups = unit_groups(me, catalog)
    divisions = [d for college in groups for d in college["divisions"]]
    if division:
        chosen = next((d for d in divisions if d["name"] == division), None)
    else:  # 처음에는 학생이 가장 많은 학부를 보여준다
        taking = Counter(t for r in people.rows() for t in (r["track1_id"], r["track2_id"]))
        chosen = max(divisions, key=lambda d: sum(taking[u["id"]] for u in d["units"]))
    if chosen is None:
        raise HTTPException(status_code=404, detail="이 학부는 볼 수 없어요.")
    units = {u["id"] for u in chosen["units"]}
    if unit_id and unit_id not in units:
        raise HTTPException(status_code=404, detail="고른 학부의 트랙이 아니에요.")
    return groups, chosen["name"], {unit_id} if unit_id else units


TermQuery = Annotated[str | None, Query(pattern=r"^20\d\d-[12]$")]
NameQuery = Annotated[str | None, Query(max_length=40)]


def _demand(me: Admin, catalog: Catalog, term: str | None, division: str | None, unit: str | None) -> dict[str, Any]:
    terms, first = _terms()
    if term is not None and term not in terms:
        raise HTTPException(status_code=404, detail="이 학기에는 강의가 없어요.")
    term = term or first
    groups, chosen, unit_ids = _scope(me, catalog, division, unit)
    lectures, plans = store.lectures(term), _plans(term)
    return {
        "terms": [{"term": t, "label": term_label(t)} for t in terms],
        "term": term,
        "colleges": groups,
        "division": chosen,
        "unit": unit,
        "released": bool(lectures),  # 강의시간표가 나온 학기인지
        "opened": rules.opened(lectures, unit_ids, _picks(term), plans),
        "not_opened": rules.not_opened(lectures, unit_ids, int(term[-1]), plans, catalog),
    }


@router.get("/demand")
def demand(
    me: ViewerDep, catalog: CatalogDep, term: TermQuery = None, division: NameQuery = None, unit: NameQuery = None
) -> dict[str, Any]:
    return _demand(me, catalog, term, division, unit)


def _when(times: list[dict[str, Any]]) -> str:
    def clock(minutes: int) -> str:
        return f"{minutes // 60:02d}:{minutes % 60:02d}"

    return ", ".join(f"{DAYS[t['day']]} {clock(t['start'])}~{clock(t['end'])}" for t in times)


@router.get("/demand.xlsx")
def demand_file(
    me: ViewerDep, catalog: CatalogDep, term: TermQuery = None, division: NameQuery = None, unit: NameQuery = None
) -> Response:
    """화면의 목록을 엑셀로. 과목, 분반, 안 열린 과목을 한 장씩 나눈다."""
    data = _demand(me, catalog, term, division, unit)
    who = catalog.units[unit]["name"] if unit else data["division"]
    sheets = [
        xlsx.Sheet(
            "개설 과목",
            ["과목코드", "과목", "이수구분", "학점", "분반", "장바구니 인원", "분반당 인원", "로드맵 인원"],
            [
                [r["code"], r["name"], r["category"], r["credits"], len(r["sections"]), r["picked"], r["per_section"]]
                + [r["planned"]]
                for r in data["opened"]
            ],
        ),
        xlsx.Sheet(
            "분반",
            ["과목코드", "과목", "분반", "주야", "시간", "장바구니 인원"],
            [
                [r["code"], r["name"], s["section"], DAY_NIGHT[s["day_night"]], _when(s["times"]), s["count"]]
                for r in data["opened"]
                for s in r["sections"]
            ],
        ),
        xlsx.Sheet(
            "미개설 과목",
            ["과목코드", "과목", "이수구분", "학점", "편성 학기", "로드맵 인원"],
            [
                [r["code"], r["name"], r["category"], r["credits"], f"{r['year']}-{r['term']}", r["planned"]]
                for r in data["not_opened"]
            ],
        ),
    ]
    return download(f"수강 수요 {term_label(data['term'])} {who}", sheets)
