"""19~23학번의 교양필수: 학점과 함께 네 자리를 다 채웠는지 본다 (rules/liberal_basic.py)."""

from typing import Any

import pytest

from app.api.home import home_view
from app.catalog import get_catalog
from app.models import Student, TakenCourse
from app.rules import draft, plan_requirements, roadmap, standards
from app.rules.graduation import check
from app.rules.settle import ahead, statuses
from tests.students import load

catalog = get_catalog()
WRITING, READING, LISTENING, CODING = SLOTS = (
    "사고와 표현",
    "영어커뮤니케이션 독해·작문",
    "영어커뮤니케이션 청취·회화",
    "AI와 SW 기초",
)
# 종합정보시스템에 적히는 이름
READ = ("영어커뮤니케이션 독해/작문 Ⅱ", 2)
LISTEN = ("영어커뮤니케이션 청취/회화 Ⅰ", 2)
WRITE, SPEAK = ("사고와 표현(읽기와 쓰기)", 2), ("사고와표현(발표와 토론)", 2)
CODE = ("문제해결을 위한 코딩 첫 걸음", 2)
NEW_WRITE, NEW_CODE = ("사고와 표현", 3), ("AI와 SW 기초", 3)
POINTS = {"earned": 0, "required": 800, "saved": 0}


def basic(name: str, credits: float, **more: Any) -> TakenCourse:
    base = {"code": None, "grade": "A0", "taken_year": 2021, "taken_term": 1, **more}
    return TakenCourse(name=name, credits=credits, category="교필", liberal_group="basic", **base)


def student(*courses: tuple[str, float], cohort: int | None = None, who: str = "2171001") -> Student:
    """교양필수만 바꾼 학생."""
    base = load()[who]
    others = [c for c in base.courses if c.liberal_group != "basic"]
    changes: dict[str, Any] = {"courses": others + [basic(*c) for c in courses]}
    return base.model_copy(update=changes | ({"cohort": cohort} if cohort else {}))


def judged(*courses: tuple[str, float], cohort: int = 2021) -> dict[str, Any]:
    result: dict[str, Any] = check(student(*courses, cohort=cohort), catalog)["liberal"]["basic"]
    return result


def names(plan: dict[str, Any]) -> list[str]:
    return [i["name"] for t in plan["terms"] for i in t["items"] if i.get("category") == "교필"]


@pytest.mark.parametrize("cohort", [2019, 2023])
def test_네_자리를_다_채워야_충족이다(cohort):
    for courses in ((WRITE, READ, LISTEN, CODE), (NEW_WRITE, READ, LISTEN, NEW_CODE)):
        line = judged(*courses, cohort=cohort)
        assert (line["met"], line["short"], line["missing"]) == (True, 0, [])


@pytest.mark.parametrize(
    ("courses", "missing", "short"),
    [
        ((NEW_WRITE, READ, NEW_CODE), [LISTENING], 2),  # 8학점
        ((WRITE, SPEAK, READ, LISTEN), [CODING], 3),  # 사고와 표현을 두 과목 들어 8학점
        ((WRITE, SPEAK, CODE, NEW_CODE), [READING, LISTENING], 4),
        ((), list(SLOTS), 10),
    ],
)
def test_학점이_차도_빠진_과목이_있으면_충족이_아니다(courses, missing, short):
    line = judged(*courses)
    assert (line["met"], line["missing"], line["short"]) == (False, missing, short)


def test_수강_중인_과목도_자리를_채운다():
    who = student(NEW_WRITE, READ, NEW_CODE)
    who.courses.append(basic(*LISTEN, grade=None, state="in_progress"))
    assert check(who, catalog)["liberal"]["basic"]["met"]


def test_이름을_모르는_교양필수는_빈자리_하나로_본다():
    assert judged(WRITE, READ, LISTEN, ("가상 교양필수", 2))["met"]
    assert len(judged(WRITE, SPEAK, READ, ("가상 교양필수", 2))["missing"]) == 1


def test_자리는_19학번부터_23학번까지만_본다():
    assert [len(catalog.rules_for(c)["liberal"]["basic_slots"]) for c in (2018, 2019, 2023, 2024)] == [0, 4, 4, 0]
    # 관리자가 고친 기준에도 자리는 남고, 교양필수 과목을 직접 정하면 그것을 쓴다
    g, slots = catalog.graduation[2019], catalog.rules_for(2019)["liberal"]["basic_slots"]
    changed = standards.engine_rules(catalog.rules, {**g, "liberal_basic": 10}, slots)
    assert changed["liberal"]["basic_slots"] == slots
    own = {**g, "courses": catalog.graduation[2024]["courses"]}
    assert standards.engine_rules(catalog.rules, own, slots)["liberal"]["basic_slots"] == []


def test_홈에_빠진_과목의_이름을_준다():
    def part(who: Student) -> dict[str, Any]:
        view = home_view(who, [], catalog, POINTS, [])
        return next(r for r in view["breakdown"] if r["kind"] == "liberal")["parts"][0]

    lacking = part(student(NEW_WRITE, READ, NEW_CODE))
    assert (lacking["label"], lacking["earned"], lacking["required"]) == ("필교", 8, 8)
    assert (lacking["met"], lacking["missing"]) == (False, [LISTENING])
    done = part(student(WRITE, READ, LISTEN, CODE))
    assert (done["met"], done["missing"]) == (True, [])


def test_초안에_빠진_과목을_이름으로_넣는다():
    who = student(NEW_WRITE, READ, NEW_CODE)
    plan = draft.plan(who, catalog)
    assert names(plan) == [LISTENING]
    assert plan_requirements.with_plan(who, plan, catalog)["liberal"]["basic"]["met"]


@pytest.mark.parametrize(("who", "cohort"), [("2471002", 2024), ("2171001", 2018)])
def test_이미_들은_영어를_초안에_다시_넣지_않는다(who, cohort):
    planned = names(draft.plan(student(NEW_WRITE, READ, LISTEN, NEW_CODE, who=who, cohort=cohort), catalog))
    assert planned and not any("영어" in name for name in planned)


def with_basics(who: Student, *items: tuple[str, float]) -> dict[str, Any]:
    """첫 학기에 교양필수를 담아 둔 로드맵."""
    plan = draft.plan(who, catalog)
    for t in plan["terms"]:
        t["items"] = [i for i in t["items"] if i.get("category") != "교필"]
    plan["terms"][0]["items"] += [
        {"lane": "교과", "code": None, "name": name, "credits": credits, "category": "교필"} for name, credits in items
    ]
    return plan


@pytest.mark.parametrize(
    ("taken", "seats", "missing"),
    [
        ((), (3, 3, 2), 0),  # 하나도 안 들은 학생의 이전 초안
        ((NEW_WRITE,), (3, 2), 1),  # 세 과목이 남았는데 5학점만 잡혀 있다
        ((NEW_WRITE, READ, NEW_CODE), (), 1),
    ],
)
def test_이전_로드맵의_교양필수_자리는_들을_수_있는_과목_수만큼_채운다(taken, seats, missing):
    who = student(*taken)
    plan = with_basics(who, *(("교양필수", credits) for credits in seats))
    assert len(plan_requirements.with_plan(who, plan, catalog)["liberal"]["basic"]["missing"]) == missing


def test_학사모_카드에_교양필수_과목_수가_나온다():
    def row(who: Student, plan: dict[str, Any]) -> dict[str, Any] | None:
        groups = plan_requirements.requirements(who, plan, catalog, POINTS)
        rows = next(g["rows"] for g in groups if g["title"] == "교양")
        return next((r for r in rows if r["label"] == "교필 과목"), None)

    who = student(NEW_WRITE, READ, NEW_CODE)
    assert row(who, draft.plan(who, catalog)) == {
        "label": "교필 과목",
        "kind": "교양",
        "done": 3,
        "planned": 1,
        "required": 4,
        "unit": "개",
    }
    empty = row(who, {"terms": []})
    assert empty and (empty["done"], empty["planned"]) == (3, 0)
    done = student(WRITE, READ, LISTEN, CODE)
    assert row(done, {"terms": []}) is None


def test_계획한_영어를_들으면_다른_이름이어도_들은_것이다():
    who = student(NEW_WRITE, READ, NEW_CODE)
    plan = with_basics(who, (LISTENING, 2))
    first = plan["terms"][0]
    place = (first["year"], first["term"], len(first["items"]) - 1)
    assert place not in statuses(who, plan)
    who.courses.append(basic(*LISTEN))
    assert statuses(who, plan)[place] == "met"
    assert LISTENING not in names(ahead(who, plan))


def test_못_들은_교양필수에는_다시_담기를_두지_않는다():
    who = student(NEW_WRITE, READ, NEW_CODE)
    plan = with_basics(who, (LISTENING, 2))
    plan["terms"][0].update(year=1, term=1)
    view = roadmap.main_view(who, plan, check(who, catalog), [], catalog)
    row = next(i for y in view["years"] for t in y["terms"] for i in t["items"] if i["name"] == LISTENING)
    assert row["missed"] and row["retry"] is False  # 편성표에 없어 열리는 학기를 알 수 없다
