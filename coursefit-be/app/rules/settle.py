"""지난 계획 정리: 학기가 지나면 계획에 담은 과목을 들었는지 본다.

계획은 학기가 지나도 저장된 그대로 두고, 볼 때마다 들은 과목과 맞춰 본다.

- met: 들은 과목이다. 어느 학기에 들었든 상관없다. 들은 과목이 이미 보이므로 계획에서는 보이지 않게 한다.
- missed: 그 학기가 지났는데(또는 수강신청이 끝났는데) 듣지 않은 과목이다. "못 들음"으로 남기고 다시 담을 수 있다.
- 나머지는 앞으로 들을 계획이다.

"선택필수교양"처럼 과목을 정하지 않은 자리는, 그 학기에 같은 구분의 과목을 계획과 따로 들었으면 채운 것으로 본다.
"""

from typing import Any, Literal

from app.catalog import norm
from app.models import Student, TakenCourse
from app.rules.liberal_basic import same
from app.rules.progress import taken_term_index, term_index

Status = Literal["met", "missed"]
Place = tuple[int, int, int]  # (학년, 학기, 그 학기 안의 순번)

# 과목을 정하지 않은 자리가 채워지는 이수구분. 자유선택은 무엇을 들어도 채워진다.
SEATS: dict[str, tuple[str, ...] | None] = {
    "교양필수": ("교필",),
    "선택필수교양": ("선필교",),
    "일반교양": ("일교",),
    "자유선택": None,
}


def _keys(code: str | None, name: str) -> set[str]:
    return {k for k in (code, norm(name)) if k}


def is_seat(item: dict[str, Any]) -> bool:
    """과목을 정하지 않고 자리만 잡아 둔 항목인지."""
    return not item.get("code") and item["name"] in SEATS


def _is_basic(item: dict[str, Any], name: str) -> bool:
    """계획에 이름으로 담은 교양필수가 그 과목인지. 종합정보시스템의 이름은 기준의 이름과 조금 다르다."""
    return item.get("category") == "교필" and not is_seat(item) and same(name, item["name"])


def closed_before(student: Student) -> int:
    """계획이 끝난 학기의 경계. 이 순번보다 앞의 학기는 더 담을 수 없다.

    이번 학기를 듣고 있으면 수강신청이 끝났으므로 이번 학기도 끝난 학기로 본다.
    """
    now = term_index(student.year, student.term)
    return now + 1 if any(c.state == "in_progress" for c in student.courses) else now


def statuses(student: Student, plan: dict[str, Any] | None) -> dict[Place, Status]:
    """계획에 담은 과목 가운데 이미 결과가 나온 것. 여기에 없는 과목은 앞으로 들을 계획이다."""
    terms = (plan or {}).get("terms", [])
    taken = {k for c in student.courses for k in _keys(c.code, c.name)}
    items = [i for t in terms for i in t["items"] if i["lane"] == "교과"]
    named = {k for i in items for k in _keys(i.get("code"), i["name"])}
    index_of = taken_term_index(student)
    closed = closed_before(student)
    out: dict[Place, Status] = {}
    for t in terms:
        index = term_index(t["year"], t["term"])
        # 계획에 이름이 없는 과목만 빈자리를 채운다
        spare: list[TakenCourse] = [
            c
            for c in student.courses
            if index_of[(c.taken_year, c.taken_term)] == index
            and not _keys(c.code, c.name) & named
            and not any(_is_basic(i, c.name) for i in items)
        ]
        seats: list[tuple[Place, str]] = []
        for position, item in enumerate(t["items"]):
            if item["lane"] != "교과":
                continue
            place = (t["year"], t["term"], position)
            if is_seat(item):
                if index < closed:
                    seats.append((place, item["name"]))
            elif _keys(item.get("code"), item["name"]) & taken or any(_is_basic(item, c.name) for c in student.courses):
                out[place] = "met"
            elif index < closed:
                out[place] = "missed"
        # 구분이 정해진 자리를 먼저 채우고, 남은 과목으로 자유선택을 채운다
        for place, name in sorted(seats, key=lambda s: SEATS[s[1]] is None):
            wanted = SEATS[name]
            hit = next((c for c in spare if wanted is None or c.category in wanted), None)
            if hit:
                spare.remove(hit)
            out[place] = "met" if hit else "missed"
    return out


def ahead(student: Student, plan: dict[str, Any]) -> dict[str, Any]:
    """앞으로 들을 과목만 남긴 계획. 학점을 셀 때 쓴다 (순번이 바뀌므로 고칠 때는 쓰지 않는다)."""
    settled = statuses(student, plan)
    terms = [
        {**t, "items": [i for n, i in enumerate(t["items"]) if (t["year"], t["term"], n) not in settled]}
        for t in plan.get("terms", [])
    ]
    return {**plan, "terms": terms}
