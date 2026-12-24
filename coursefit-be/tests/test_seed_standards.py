"""비어 있는 기준을 학교 자료로 채우는 명령 (app/seed_standards.py)과 그 자료."""

import json

import pytest
from fastapi.testclient import TestClient

from app import seed_standards, standards
from app.api import deps
from app.catalog import DATA, get_catalog, ipp_only
from app.main import app
from app.rules.graduation import CATEGORY_KO
from app.rules.standards import PlanItem, plan_key
from app.store import store
from tests.admins import enter
from tests.students import load

PLANS = json.loads((DATA / "catalog" / "college_plans.json").read_text())
WEB = "eng-4910"


@pytest.fixture(autouse=True)
def empty():
    store.reset()


def run(monkeypatch, capsys, *args: str) -> str:
    monkeypatch.setattr("sys.argv", ["seed_standards", *args])
    assert seed_standards.main() == 0
    return capsys.readouterr().out


EVERY = [(u, 2026, items) for u, items in PLANS["plans"].items()] + [
    (u, PLANS["meta"]["until"], items) for u, items in PLANS["older"].items()
]


@pytest.mark.parametrize(("unit_id", "cohort", "plan"), EVERY, ids=[f"{u}-{c}" for u, c, _ in EVERY])
def test_추천_과목은_편성표에_있고_전공기초와_전공필수를_모두_담는다(unit_id, cohort, plan):
    catalog, items = get_catalog().for_cohort(cohort), [PlanItem.model_validate(i).model_dump() for i in plan]
    rows = {plan_key(r): r for r in catalog.unit_courses(unit_id)}
    assert len({plan_key(i) for i in items}) == len(items)
    assert all(plan_key(i) in rows and not ipp_only(rows[plan_key(i)]) for i in items)
    needed = {key for key, r in rows.items() if r["category"] != "elective" and not ipp_only(r)}
    assert {plan_key(i) for i in items if i["must"]} == needed
    # 전공 학점을 다 채우고, 그보다 많이 권하지 않는다 (2·3학점 과목이 섞여 1학점은 넘을 수 있다)
    need = 78 if catalog.units[unit_id]["type"] in ("department", "major") else 39
    assert need <= sum(rows[plan_key(i)]["credits"] for i in items) <= need + 1


def test_이어지는_과목은_앞_과목이_먼저_온다():
    """Ⅰ 없이 Ⅱ만 권하거나 Ⅱ를 먼저 권하지 않는다."""
    wrong = []
    for unit_id, cohort, items in EVERY:
        at = {i["name"].replace(" ", ""): (i["year"], i["term"]) for i in items}
        listed = {r["name"].replace(" ", "") for r in get_catalog().for_cohort(cohort).unit_courses(unit_id)}
        for name, place in at.items():
            first = name.replace("Ⅱ", "Ⅰ") if "Ⅱ" in name else name[:-1] + "1" if name.endswith("2") else name
            if first != name and first in listed and at.get(first, place) >= place:
                wrong.append((unit_id, cohort, name))
    assert wrong == []


def test_교육과정이_바뀐_트랙은_학번에_맞는_과목을_넣는다(monkeypatch, capsys):
    run(monkeypatch, capsys, "--apply")
    machine = next(u for u, unit in get_catalog().units.items() if unit["name"] == "기계시스템디자인트랙")
    until, catalog = PLANS["meta"]["until"], standards.current_catalog()
    assert "CAD2" in {c["name"] for c in catalog.for_cohort(until).unit_courses(machine)}
    assert "CAD2" not in {c["name"] for c in catalog.for_cohort(until + 1).unit_courses(machine)}
    names = {
        year: {i["name"] for i in standards.get("curriculum", f"{machine}:{year}").active} for year in range(2021, 2027)
    }
    assert [year for year, found in names.items() if "CAD2" in found] == list(range(2021, until + 1))
    assert [year for year, found in names.items() if "CAD응용" in found] == list(range(until + 1, 2027))


def machine_design(courses: list[dict]) -> dict[str, str]:
    """옛 교육과정에서는 전공필수, 새 교육과정에서는 전공선택인 과목과, 한쪽에만 있는 과목."""
    return {
        c["name"]: CATEGORY_KO.get(c["category"], c["category"])
        for c in courses
        if c["name"] in ("기계설계", "CAD2", "CAD응용")
    }


OLD, NEW = {"기계설계": "전필", "CAD2": "전필"}, {"기계설계": "전선", "CAD응용": "전필"}


@pytest.mark.parametrize(("cohort", "expected"), [(2024, OLD), (2025, NEW)])
def test_학생에게는_자기_학번의_편성표를_보여준다(cohort, expected):
    student = next(iter(load().values())).model_copy(update={"cohort": cohort})
    store.upsert_student(student)
    headers = {"X-Student-Id": deps.sessions.create(student)}
    detail = TestClient(app).get("/api/tracks/eng-4931", headers=headers).json()
    assert machine_design([c for y in detail["years"] for t in y["terms"] for c in t]) == expected


def test_관리자는_고른_학번의_편성표를_본다():
    """학생으로도 로그인한 브라우저에서 열어도, 그 학생이 아니라 화면에서 고른 학번을 따른다."""
    student = next(iter(load().values())).model_copy(update={"cohort": 2025})
    store.upsert_student(student)
    headers, me = {"X-Student-Id": deps.sessions.create(student)}, enter()
    for cohort, expected in ((2024, OLD), (2025, NEW)):
        url = f"/api/admin/curriculum/eng-4931?cohort={cohort}"
        assert machine_design(me.get(url, headers=headers).json()["courses"]) == expected


def test_편성표가_있는_트랙은_빠짐없이_채운다():
    catalog = get_catalog()
    assert set(PLANS["plans"]) == {u for u in catalog.units if catalog.unit_courses(u)}


def test_보여주기만_하면_아무것도_넣지_않는다(monkeypatch, capsys):
    assert "넣을 것: 331개" in run(monkeypatch, capsys)
    assert not standards.every("curriculum")


def test_단과대_이름으로_넣고_다시_돌려도_그대로다(monkeypatch, capsys):
    assert "넣었다: 331개" in run(monkeypatch, capsys, "--apply")
    browser = enter("college", "IT공과대학")
    page = browser.get(f"/api/admin/curriculum/{WEB}", params={"cohort": 2026}).json()
    assert page["items"] == PLANS["plans"][WEB]
    (log,) = browser.get(f"/api/admin/curriculum/{WEB}/history", params={"cohort": 2026}).json()["items"]
    assert log["admin"] == "IT공과대학"
    # 로드맵 초안이 이 추천을 쓴다
    assert len(standards.current_catalog().plan_for(WEB, 2026)) == len(PLANS["plans"][WEB])
    assert "넣었다: 0개" in run(monkeypatch, capsys, "--apply")


def test_관리자가_저장한_기준은_건드리지_않는다(monkeypatch, capsys):
    mine = PLANS["plans"][WEB][:1]
    standards.apply("curriculum", f"{WEB}:2026", mine, "IT공과대학", seen=0)
    standards.save_draft("certification", "hmnart-5579", {"required": [], "optional": [], "min": 0}, seen=0)
    assert "넣을 것: 329개" in run(monkeypatch, capsys)  # 미리 보여주는 개수에도 넣지 않는다
    assert "넣었다: 329개" in run(monkeypatch, capsys, "--apply")
    assert standards.get("curriculum", f"{WEB}:2026").active == mine
    assert standards.get("certification", "hmnart-5579").draft == {"required": [], "optional": [], "min": 0}


def test_컴퓨터공학부는_캡스톤디자인_작품을_꼭_내야_한다(monkeypatch, capsys):
    """학부 공지: 17학번부터 필수. 파일에 있던 "넷 가운데 하나"를 바꾼다."""
    before = standards.get("certification", WEB).active
    assert (before["min"], len(before["optional"])) == (1, 4)
    run(monkeypatch, capsys, "--apply")
    names = ("모바일소프트웨어트랙", "빅데이터트랙", "디지털콘텐츠ㆍ가상현실트랙", "웹공학트랙")
    for unit_id in (u for u, unit in get_catalog().units.items() if unit["name"] in names):
        state = standards.get("certification", unit_id)
        assert [i["kind"] for i in state.active["required"]] == ["capstone"]
        assert not state.active["optional"] and state.draft is None


def test_졸업_인증을_모두_적용한다(monkeypatch, capsys):
    run(monkeypatch, capsys, "--apply")
    states = standards.every("certification")
    assert len(states) >= 37
    assert not [key for key, state in states.items() if state.draft is not None or state.active is None]


def test_졸업_인증에_필요한_과목이_추천에_들어_있다():
    """졸업하려면 들어야 하는 과목을 빼고 권하지 않는다."""
    needs = {
        "전자트랙": "전자종합설계프로젝트",
        "시스템반도체트랙": "시스템반도체캡스톤디자인",
        "AI응용학과": "인공지능 캡스톤 디자인",
        "융합보안학과": "융합보안 캡스톤 디자인",
        "미래모빌리티학과": "모빌리티 종합설계 프로젝트",
    }
    units = get_catalog().units
    names = {units[u]["name"]: {i["name"] for i in items} for u, items in PLANS["plans"].items()}
    assert [unit for unit, course in needs.items() if course not in names[unit]] == []
