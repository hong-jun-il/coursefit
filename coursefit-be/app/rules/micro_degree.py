"""MD(Micro Degree, 시안 3g): 로드맵마다 MD 과정 하나를 골라 두고, 그 과정의 과목을 얼마나 들었고 담았는지 본다.

기준은 학교 홈페이지의 2026학년도 운영 MD 과정 목록(`data/catalog/micro_degrees.json`)이다.

- 과정별로 9학점(3과목)을 들으면 이수가 인정된다. 들은 것(이수와 수강 중)과 이 로드맵에 담은 것을 따로 센다.
- 과목 학점은 MD 자료에 없어서, 편성표에서 이름이 같은 과목을 찾아 쓴다.
  찾지 못한 과목은 학점 없이 보여 주고 담지 못한다.
- 유형1이 전공선택으로 인정되는 것은 졸업요건 판정에 넣지 않았다 (어느 트랙의 전공선택인지 확인하지 못했다).
"""

from typing import Any

from app.catalog import Catalog, norm
from app.models import Student
from app.rules.credit_cap import term_cap
from app.rules.plan_edit import add_item, calendar_of
from app.rules.progress import term_index
from app.rules.settle import ahead

REGULAR_TERMS = 8


def find(catalog: Catalog, md_id: str | None) -> dict[str, Any] | None:
    return next((m for m in catalog.micro_degrees["courses"] if m["id"] == md_id), None)


def options(catalog: Catalog) -> list[dict[str, Any]]:
    """MD 고르기의 목록: 이름과 유형(1·2), 구분(융합형 등)."""
    keys = ("id", "name", "type", "kind")
    return [{k: m[k] for k in keys} for m in catalog.micro_degrees["courses"]]


def names(catalog: Catalog, md_id: str | None) -> set[str]:
    """고른 MD 과정의 과목 이름(norm). 로드맵의 과목 줄에 MD 표시를 붙일 때 쓴다."""
    md = find(catalog, md_id)
    return {norm(s) for s in md["subjects"]} if md else set()


def _units(student: Student) -> list[str]:
    return [u for u in (student.program.track1, student.program.track2) if u]


def view(student: Student, plan: dict[str, Any], catalog: Catalog, md_id: str | None) -> dict[str, Any] | None:
    """고른 MD의 진행: 과목마다 들었는지(성적), 담았는지(학기), 담을 수 있는지. 고른 것이 없으면 None.

    taken은 들은 학점, planned는 담은 학점이다. 둘 다 이수 기준(9학점)에서 끊는다.
    """
    md = find(catalog, md_id)
    if md is None:
        return None
    required = catalog.micro_degrees["required_credits"]
    taken = {norm(c.name): c for c in student.courses}
    planned: dict[str, tuple[dict[str, Any], dict[str, Any]]] = {}
    for t in ahead(student, plan)["terms"]:
        for item in t["items"]:
            if item["lane"] == "교과":
                planned.setdefault(norm(item["name"]), (t, item))
    courses = []
    taken_credits = planned_credits = 0.0
    for subject in md["subjects"]:
        key = norm(subject)
        found = catalog.find_course(subject, _units(student))
        row: dict[str, Any] = {
            "name": subject,
            "credits": found[1]["credits"] if found else None,
            "code": found[1]["code"] if found else None,
            "unit_id": found[0] if found else None,
            "state": "open",
            "grade": None,
            "term": None,
        }
        if key in taken:
            c = taken[key]
            taken_credits += c.credits
            row.update(state="taken", credits=c.credits, grade=c.grade if c.state == "done" else None)
            if c.state != "done":
                row["term"] = {"year": student.year, "term": student.term}
        elif key in planned:
            t, item = planned[key]
            planned_credits += item["credits"]
            row.update(
                state="planned",
                credits=item["credits"],
                term={"year": t["year"], "term": t["term"]},
            )
        courses.append(row)
    done = min(taken_credits, required)
    return {
        "id": md["id"],
        "name": md["name"],
        "type": md["type"],
        "kind": md["kind"],
        "required": required,
        "taken": done,
        "planned": min(planned_credits, required - done),
        "courses": courses,
    }


def add_course(
    student: Student, plan: dict[str, Any], catalog: Catalog, result: dict[str, Any], name: str
) -> tuple[dict[str, Any], tuple[int, int]]:
    """MD 과목을 담을 수 있는 가장 가까운 앞으로의 학기에 담은 새 계획과 그 학기를 돌려준다.

    편성표의 학기(1학기·2학기)가 맞고, 학기 최대 학점이 남은 학기다. 담을 곳이 없으면 ValueError.
    """
    found = catalog.find_course(name, _units(student))
    if found is None:
        raise ValueError("그 과목을 편성표에서 찾지 못했어요.")
    unit_id, course = found
    now = term_index(student.year, student.term)
    last = max([REGULAR_TERMS - 1, *(term_index(t["year"], t["term"]) for t in plan.get("terms", []))])
    for index in range(now + 1, last + 1):
        year, term = index // 2 + 1, index % 2 + 1
        if course["semester"] and calendar_of(student, year, term)[1] != course["semester"]:
            continue
        used = next((t["credits"] for t in plan.get("terms", []) if (t["year"], t["term"]) == (year, term)), 0)
        if used + course["credits"] > term_cap(student, catalog, index):
            continue
        new = add_item(student, plan, catalog, result, year, term, "교과", course["name"], course["code"], unit_id)
        return new, (year, term)
    raise ValueError("담을 수 있는 학기가 없어요.")
