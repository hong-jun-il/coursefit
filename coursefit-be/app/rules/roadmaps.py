"""로드맵 여러 개 (시안 3c): 학생은 확정 로드맵을 세 개까지 만들고, 그중 하나가 대표다.

대표 로드맵은 홈의 졸업요건, 공개, 선배와 견주기에 쓴다. 들은 과목과 지난 활동은 모든 로드맵이 함께 쓴다.
로드맵이 트랙을 따로 가지면(program) 그 트랙으로 바꿨다고 보고 판정한다. 실제 트랙은 바꾸지 않는다.
"""

import copy
from typing import Any

from app.catalog import Catalog
from app.models import PastActivity, Program, Student
from app.rules import plan_edit
from app.rules.graduation import check, reclassify
from app.rules.progress import graduating_term, term_index

LIMIT = 3
NAME_MAX = 12
REGULAR_YEARS = 4


def default_name(taken: set[str]) -> str:
    """새 로드맵의 이름: "로드맵 2"처럼 아직 쓰지 않은 가장 작은 번호."""
    n = 1
    while f"로드맵 {n}" in taken:
        n += 1
    return f"로드맵 {n}"


def clean_name(name: str, taken: set[str]) -> str:
    """쓸 수 있는 이름으로 다듬는다. 쓸 수 없으면 ValueError. taken은 다른 로드맵의 이름이다."""
    name = " ".join(name.split())
    if not name:
        raise ValueError("이름을 적어 주세요.")
    if len(name) > NAME_MAX:
        raise ValueError(f"이름은 {NAME_MAX}자까지 쓸 수 있어요.")
    if name in taken:
        raise ValueError("같은 이름의 로드맵이 있어요.")
    return name


def as_planned(student: Student, row: dict[str, Any] | None, past: list[PastActivity], catalog: Catalog) -> Student:
    """이 로드맵으로 볼 때의 학생: 로드맵의 트랙과, 직접 적은 지난 활동을 붙인다."""
    update: dict[str, Any] = {"past_activities": past}
    tracks = (row or {}).get("program")
    if tracks:
        program = Program(**tracks, status="planned")
        mine = student.program
        if (program.type, program.track1, program.track2) != (mine.type, mine.track1, mine.track2):
            update["program"] = program
            update["courses"] = reclassify(student, program, catalog)[0]
    return student.model_copy(update=update)


def brief(student: Student, row: dict[str, Any], catalog: Catalog) -> dict[str, Any]:
    """로드맵 목록의 한 줄. student는 as_planned로 이 로드맵에 맞춘 학생이다."""
    program = student.program
    last = graduating_term(student, row["plan"])
    return {
        "id": row["id"],
        "name": row["name"],
        "main": row["kind"] == "main",
        "tracks": [catalog.unit_name(u) for u in (program.track1, program.track2) if u],
        "graduates": {"year": last["year"], "term": last["term"]},
    }


# ---------- 새 로드맵 ----------
def blank_plan(plan: dict[str, Any]) -> dict[str, Any]:
    """계획을 비운다. 학교가 배정하는 과목은 뺄 수 없으므로 남긴다. 직접 추가한 학기는 없앤다."""
    terms = []
    for t in copy.deepcopy(plan.get("terms", [])):
        if t["year"] > REGULAR_YEARS:
            continue
        t["items"] = [i for i in t["items"] if i.get("assigned")]
        t["credits"] = sum(i["credits"] for i in t["items"] if i["lane"] == "교과")
        t["points"] = 0
        terms.append(t)
    return {**plan, "terms": terms, "warnings": []}


def senior_program(student: Student, tracks: list[str], catalog: Catalog) -> Program | None:
    """선배 로드맵을 가져올 때 따라 할 트랙. 내 트랙과 같거나 내가 고를 수 없는 조합이면 None(내 트랙 그대로)."""
    mine = student.program
    if mine.type != "conv1" or not mine.track1 or not mine.track2 or len(tracks) != 2:
        return None
    if set(tracks) == {mine.track1, mine.track2}:
        return None
    first = catalog.first_track_options(student.admission_unit_id, student.day_night)
    allowed = set(catalog.selectable_units())
    # 내 1트랙이 들어 있으면 1트랙은 그대로 두고 2트랙만 바꾼다
    for one, two in sorted((tracks, tracks[::-1]), key=lambda pair: pair[0] != mine.track1):
        if one in first and two in allowed:
            return Program(type="conv1", track1=one, track2=two, status="planned")
    return None


def from_senior(
    student: Student, plan: dict[str, Any], data: dict[str, Any], catalog: Catalog
) -> tuple[dict[str, Any], int]:
    """빈 계획에 선배의 같은 학기 항목을 담는다. 담은 계획과 담은 수를 돌려준다.

    선배가 한 학기와 같은 내 학기에만 넣는다. 이미 지난 학기의 것과, 들었거나 담을 수 없는 것은 뺀다.
    """
    now = term_index(student.year, student.term)
    result = check(student, catalog)
    taken = 0
    for t in data.get("terms", []):
        if term_index(t["year"], t["term"]) < now:
            continue
        for it in t["items"]:
            try:
                plan = plan_edit.add_item(
                    student,
                    plan,
                    catalog,
                    result,
                    t["year"],
                    t["term"],
                    it["lane"],
                    it["name"],
                    it.get("code"),
                    it.get("unit_id"),
                    it.get("activity") or ("기타" if it["lane"] == "교외" else None),
                )
                taken += 1
            except ValueError:
                continue
    return plan, taken


# ---------- 지난 활동 ----------
def add_past(
    student: Student, year: int, term: int, lane: str, name: str, activity: str | None = None
) -> list[PastActivity]:
    """지난 학기에 한 활동을 더한 새 목록. 더할 수 없으면 ValueError."""
    if lane == "교과":
        raise ValueError("들은 과목은 종정시 기록을 그대로 써요.")
    if lane not in plan_edit.LANES:
        raise ValueError("담을 수 없는 종류예요.")
    if plan_edit.term_state(student, year, term) != "done":
        raise ValueError("지난 학기에만 적을 수 있어요.")
    name = name.strip()
    if not name:
        raise ValueError("이름을 적어 주세요.")
    if lane == "교외" and activity not in plan_edit.ACTIVITIES:
        raise ValueError("어떤 활동인지 골라 주세요.")
    new = PastActivity(year=year, term=term, lane=lane, name=name, activity=activity if lane == "교외" else None)
    for old in student.past_activities:
        same_term = (old.year, old.term) == (year, term)
        # 자격증은 한 번만 따면 되므로 다른 학기에 적었어도 다시 적지 않는다
        if old.lane == lane and plan_edit.norm(old.name) == plan_edit.norm(name) and (same_term or lane == "자격증"):
            raise ValueError("이미 적었어요.")
    return [*student.past_activities, new]


def remove_past(student: Student, index: int, name: str) -> list[PastActivity]:
    items = list(student.past_activities)
    if not 0 <= index < len(items) or items[index].name != name:
        raise ValueError("그 활동을 찾지 못했어요. 화면을 새로 고쳐 주세요.")
    items.pop(index)
    return items
