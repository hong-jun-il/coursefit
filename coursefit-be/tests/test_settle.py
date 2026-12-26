"""지난 학기에 담은 과목을 들었는지 맞춰 보는 규칙 (rules/settle.py)과, 그것을 쓰는 화면 데이터."""

from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.api.home import home_view
from app.catalog import get_catalog
from app.main import app
from app.models import Student, TakenCourse
from app.rules import draft, plan_edit, plan_requirements, progress, roadmap, seniors
from app.rules.graduation import check
from app.rules.settle import ahead, statuses
from app.store import store
from tests.students import load
from tests.test_api import finish_confirmed

catalog = get_catalog()
MISSED = "정보보안"


def take(item: dict[str, Any], year: int, term: int, category: str = "전선") -> TakenCourse:
    return TakenCourse(
        code=item.get("code"),
        name=item["name"],
        credits=item["credits"],
        category=category,  # type: ignore[arg-type]
        taken_year=year,
        taken_term=term,
        grade="A0",
    )


def passed(missed: str | None = MISSED, liberal: bool = False) -> tuple[Student, dict[str, Any]]:
    """4학년 1학기를 마치고 4학년 2학기를 앞둔 학생. missed 과목만 계획대로 듣지 못했다."""
    student = load()["2471002"]
    plan = draft.plan(student, catalog)
    first = next(t for t in plan["terms"] if (t["year"], t["term"]) == (4, 1))
    at = first["calendar_year"], first["calendar_term"]
    done = [c.model_copy(update={"state": "done", "grade": "A0"}) for c in student.courses]
    done += [take(i, *at) for i in first["items"] if i.get("code") and i["name"] != missed]
    if liberal:
        done.append(take({"name": "영화의 이해", "credits": 3}, *at, category="선필교"))
    update = {"courses": done, "year": 4, "term": 2, "calendar_year": at[0], "calendar_term": 2}
    return student.model_copy(update=update), plan


def term_of(view: dict[str, Any], year: int, term: int) -> dict[str, Any]:
    return next(t for y in view["years"] for t in y["terms"] if (t["year"], t["term"]) == (year, term))


def view_of(student: Student, plan: dict[str, Any]) -> dict[str, Any]:
    return roadmap.main_view(student, plan, check(student, catalog), [], catalog)


def test_들은_과목은_한_번만_보이고_못_들은_과목은_표시한다():
    student, plan = passed()
    items = [i for i in term_of(view_of(student, plan), 4, 1)["items"] if i["credits"]]
    names = [i["name"] for i in items]
    assert len(names) == len(set(names))
    missed = {i["name"]: i for i in items if i.get("missed")}
    assert set(missed) == {MISSED, "선택필수교양"}
    assert missed[MISSED]["retry"] and missed[MISSED]["again"] is None
    assert not missed["선택필수교양"]["retry"]  # 과목을 정하지 않은 자리는 다시 담을 과목이 없다


def test_일반교양_자리는_일반교양을_들으면_채워진다():
    student, plan = passed()
    first = next(t for t in plan["terms"] if (t["year"], t["term"]) == (4, 1))
    at = first["calendar_year"], first["calendar_term"]
    seat = {"lane": "교과", "code": None, "name": "일반교양", "credits": 3, "category": "일교"}
    plan = {**plan, "terms": [{**t, "items": [*t["items"], seat]} if t is first else t for t in plan["terms"]]}
    place = (4, 1, len(first["items"]))
    assert statuses(student, plan)[place] == "missed"
    course = take({"name": "생활 속의 법", "credits": 3}, *at, category="일교")
    assert statuses(student.model_copy(update={"courses": [*student.courses, course]}), plan)[place] == "met"


def test_달성률은_들은_과목을_두_번_세지_않는다():
    for missed, done in ((None, 6), (MISSED, 5)):
        student, plan = passed(missed, liberal=True)
        home = home_view(
            student, [{"kind": "main", "plan": plan}], catalog, {"earned": 0, "required": 800, "saved": 0}, []
        )
        term = next(t for t in home["roadmap"]["terms"] if t["label"] == "4-1")
        assert (term["done"], term["planned"]) == (done, 6)
    assert term["percent"] == 83


def test_과목을_정하지_않은_자리는_같은_구분의_과목을_들으면_채운다():
    student, plan = passed(None, liberal=True)
    assert "missed" not in statuses(student, plan).values()
    student, plan = passed(None)
    assert list(statuses(student, plan).values()).count("missed") == 1


def test_수강_중인_학기에_신청하지_않은_과목도_못_들은_것으로_본다():
    student, plan = passed()
    now = [take({"name": "영화의 이해", "credits": 3}, student.calendar_year, 2, category="일교")]
    now[0].state = "in_progress"
    assert "missed" not in {s for p, s in statuses(student, plan).items() if p[:2] == (4, 2)}
    student = student.model_copy(update={"courses": student.courses + now})
    last = [s for p, s in statuses(student, plan).items() if p[:2] == (4, 2)]
    assert last.count("met") == 1 and last.count("missed") == len(last) - 1


def test_못_들은_과목은_앞으로_들을_학점으로_세지_않는다():
    student, plan = passed(None)
    short_student, _ = passed()
    for who in (student, short_student):
        later = plan_requirements.with_plan(who, ahead(who, plan), catalog)
        assert later["total"]["in_progress"] == 15  # 4학년 2학기의 자유선택 다섯 자리뿐이다
        groups = plan_requirements.requirements(who, plan, catalog, {"earned": 0, "required": 800, "saved": 0})
        assert all(r["planned"] == 0 for g in groups if g["title"] and "트랙" in g["title"] for r in g["rows"])


def test_못_들은_과목을_다시_담는다():
    student, plan = passed(liberal=True)
    result = check(student, catalog)
    code = next(i["code"] for t in plan["terms"] for i in t["items"] if i["name"] == MISSED)
    options = plan_edit.retry_options(student, plan, catalog, result, code, MISSED)
    # 1학기에만 열리는 과목이라 4학년 2학기에는 담을 수 없고, 학기를 하나 더 다녀야 한다
    assert options["semester"] == 1
    assert [(t["year"], t["term"], t["new"], t["room"]) for t in options["terms"]] == [(5, 1, True, True)]
    again = plan_edit.add_item(student, plan, catalog, result, 5, 1, "교과", MISSED, code, options["unit_id"])
    view = view_of(student, again)
    row = next(i for i in term_of(view, 4, 1)["items"] if i["name"] == MISSED)
    assert row["again"] == {"year": 5, "term": 1} and not row["retry"]
    assert [i["name"] for i in term_of(view, 5, 1)["items"]] == [MISSED]
    with pytest.raises(ValueError, match="이미 담은"):
        plan_edit.add_item(student, again, catalog, result, 5, 1, "교과", MISSED, code)
    # 다시 들으면 처음 담았던 학기도 채운 것이 된다
    last = take({"name": "한국사의 이해", "credits": 3}, student.calendar_year, 2, category="일교")
    retaken = take({"name": MISSED, "code": code, "credits": 3}, student.calendar_year + 1, 1)
    now = {"year": 5, "term": 2, "calendar_year": student.calendar_year + 1}
    student = student.model_copy(update={**now, "courses": [*student.courses, last, retaken]})
    assert MISSED not in [i["name"] for i in term_of(view_of(student, again), 4, 1)["items"]]
    met = {p for p, s in statuses(student, again).items() if s == "met"}
    assert progress.timeline(student, again, met=met)["terms"][6]["percent"] == 100


def test_담기_목록은_못_들은_과목을_먼저_보여준다():
    student, plan = passed()
    options = plan_edit.course_options(student, plan, catalog, check(student, catalog), 5, 1, "")
    assert options["offered"][0]["name"] == MISSED
    assert options["offered"][0]["missed_term"] == {"year": 4, "term": 1}
    assert options["offered"][0]["state"] == "open"


def test_두_학기_뒤에_담으면_사이의_학기도_생긴다():
    student, plan = passed()
    result = check(student, catalog)
    course = next(r for r in catalog.curriculum[student.program.track1 or ""] if r["semester"] == 2 and r["year"] == 4)
    plan = plan_edit.add_item(student, plan, catalog, result, 5, 2, "교과", course["name"], course["code"])
    assert [(t["year"], t["term"]) for t in plan["terms"]][-2:] == [(5, 1), (5, 2)]


def test_못_들은_과목은_공개하지_않고_선배에게서_담을_수_있다():
    student, plan = passed()
    view = view_of(student, plan)
    shared = seniors.snapshot(view, student.program, grades=False)
    assert MISSED not in [i["name"] for t in shared["terms"] for i in t["items"]]
    assert not seniors.has({"lane": "교과", "name": MISSED}, seniors.holdings(student, view))


def test_다시_담을_학기를_묻는_API():
    store.reset()
    client = TestClient(app)
    headers = finish_confirmed(client, "2471002")
    got = client.get("/api/roadmap/retry", headers=headers, params={"name": MISSED})
    assert got.status_code == 200
    assert [(t["year"], t["term"]) for t in got.json()["terms"]][0] == (4, 1)
    assert client.get("/api/roadmap/retry", headers=headers, params={"name": "없는 과목"}).status_code == 409
