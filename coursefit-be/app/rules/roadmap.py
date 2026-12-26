"""로드맵 화면. 들은 과목, 저장된 계획, 담아 둔 비교과를 학기 순서로 이어 붙인다."""

from typing import Any

from app.catalog import Catalog, norm
from app.models import MAJOR_CATEGORIES, Program, Student
from app.rules.credit_cap import term_cap
from app.rules.graduation import assign_slots, gpa
from app.rules.progress import program_term_index, taken_term_index, term_index
from app.rules.settle import is_seat, statuses

CATEGORY_LABEL = {
    "전기": "전공기초",
    "전필": "전공필수",
    "전선": "전공선택",
    "교필": "교양",
    "선필교": "교양",
    "일교": "교양",
    "일선": "일반선택",
}
# 로드맵 과목 이름 옆 태그. 편성표의 구분(basic 등)과 종정시의 이수 구분(전기 등)을 같은 줄임말로 맞춘다.
MAJOR_SHORT = {"basic": "전기", "required": "전필", "elective": "전선"}
COMBO_LABELS = "ABCDEFGH"
RECOGNITION = "학점인정"  # 학점 인정 과정, K-MOOC (rules/recognition.py)
REGULAR_TERMS = 8  # 4학년 2학기까지의 학기 수


def plan_tag(item: dict[str, Any], two_tracks: bool) -> str:
    """계획 항목이 무엇을 채우는지 짧게: 1트랙, 2트랙, 전공(트랙이 하나일 때), 교양, 자유선택, 비교과, 자격증, 교외.

    학점 인정 항목은 과정 이름(산학협력, K-MOOC 등)이다. 과목은 담을 때 붙인 slot(몇 번째 트랙의 전공인지)과
    category(이수구분)로 가른다.
    """
    if item["lane"] == RECOGNITION:
        return item["group_name"]
    if item["lane"] != "교과":
        return item["lane"]  # 비교과, 자격증, 교외
    if item.get("slot"):
        return f"{item['slot']}트랙" if two_tracks else "전공"
    return "자유선택" if item.get("category") == "일선" else "교양"


def plan_major(item: dict[str, Any], program: Program, catalog: Catalog) -> str | None:
    """계획에 담은 과목이 내 트랙의 전기·전필·전선 가운데 무엇인지. 트랙 편성표에 없으면 None."""
    if item["lane"] != "교과":
        return None
    units = [program.track1, program.track2]
    if item.get("slot") == 2:
        units.reverse()
    for unit_id in units:
        hit = catalog.lookup(unit_id, item.get("code"), item["name"])
        if hit and hit["category"] in MAJOR_SHORT:
            return MAJOR_SHORT[hit["category"]]
    return None


def course_tag(category: str, slot: int | None, program: Program) -> str:
    """들은 과목의 태그. 전공은 계획과 같이 1트랙·2트랙(트랙이 하나면 전공)으로, 나머지는 교양 등으로 쓴다."""
    if category not in MAJOR_CATEGORIES:
        return CATEGORY_LABEL[category]
    return f"{slot}트랙" if slot and program.track2 else "전공"


def program_term(student: Student, program: dict[str, Any]) -> tuple[int, int] | None:
    """담은 비교과 프로그램이 들어갈 학기 (학년, 학기). 운영 시작일의 달력 학기를 학생의 학기로 옮긴다."""
    index = program_term_index(student, program)
    return None if index is None else (index // 2 + 1, index % 2 + 1)


def main_view(
    student: Student,
    plan: dict[str, Any],
    result: dict[str, Any],
    saved_programs: list[dict[str, Any]],
    catalog: Catalog,
    md_names: set[str] | None = None,
) -> dict[str, Any]:
    """확정 로드맵: 지난 학기는 들은 과목과 학생이 적은 활동, 앞으로의 학기는 계획.

    담았지만 듣지 못한 과목은 missed로 표시하고, 이미 다시 담았으면 그 학기(again)를 함께 준다.
    md_names는 고른 MD 과정의 과목 이름(norm)이다. 그 과목에는 MD 표시를 붙인다.
    """
    current = term_index(student.year, student.term)
    index_of = taken_term_index(student)
    terms: dict[int, dict[str, Any]] = {}
    md_names = md_names or set()

    def term(i: int) -> dict[str, Any]:
        return terms.setdefault(i, {"courses": [], "items": [], "plan_credits": 0.0, "other_credits": 0.0})

    for c in assign_slots(student.courses, student.program, catalog):
        t = term(index_of[(c.taken_year, c.taken_term)])
        t["courses"].append(c)
        t["items"].append(
            {
                "kind": "course",
                "name": c.name,
                "code": c.code,
                "slot": c.slot,  # 귀속 트랙 (1, 2). 선배 로드맵에서 담을 때 어느 트랙 과목인지 본다
                "tag": course_tag(c.category, c.slot, student.program),
                "major": c.category if c.category in MAJOR_CATEGORIES else None,
                "credits": c.credits,
                "grade": c.grade if c.state == "done" else None,
                "retake": c.retake,
                "removable": False,
                "md": norm(c.name) in md_names,
            }
        )
    settled = statuses(student, plan)
    again = {
        key: {"year": p["year"], "term": p["term"]}
        for p in plan.get("terms", [])
        for n, i in enumerate(p["items"])
        if i["lane"] == "교과" and not is_seat(i) and (p["year"], p["term"], n) not in settled
        for key in (i.get("code"), norm(i["name"]))
        if key
    }
    for planned in plan.get("terms", []):
        t = term(term_index(planned["year"], planned["term"]))
        for position, item in enumerate(planned["items"]):
            status = settled.get((planned["year"], planned["term"], position))
            if status == "met":
                continue  # 들은 과목으로 이미 보인다
            course = item["lane"] == "교과"
            recognized = item["lane"] == RECOGNITION
            if course and status is None:
                t["plan_credits"] += item["credits"]
            elif recognized:
                t["other_credits"] += item["credits"]
            assigned = bool(item.get("assigned"))
            row = {
                "kind": "plan",
                "name": item["name"],
                "code": item.get("code"),
                "activity": item.get("activity"),
                "tag": plan_tag(item, bool(student.program.track2)),
                "major": plan_major(item, student.program, catalog),
                "credits": item["credits"] if course or recognized else None,
                "points": item.get("points"),
                "grade": None,
                "assigned": assigned,
                "removable": not assigned,
                "plan_index": position,
                "md": course and norm(item["name"]) in md_names,
            }
            if recognized:
                row["lane"] = RECOGNITION
            if status == "missed":
                row["missed"] = True
                row["again"] = again.get(item.get("code")) or again.get(norm(item["name"]))
                # 교양필수는 편성표에 없어 열리는 학기를 알 수 없다
                row["retry"] = not is_seat(item) and item.get("category") != "교필" and row["again"] is None
            t["items"].append(row)
    for position, past in enumerate(student.past_activities):
        term(term_index(past.year, past.term))["items"].append(
            {
                "kind": "record",
                "name": past.name,
                "activity": past.activity,
                "tag": past.lane,
                "credits": None,
                "points": None,
                "grade": None,
                "removable": True,
                "record_index": position,
            }
        )
    for program in saved_programs:
        placed = program_term(student, program)
        if placed is None:
            continue
        term(term_index(*placed))["items"].append(
            {
                "kind": "program",
                "name": program["title"],
                "tag": "비교과",
                "credits": None,
                "points": program.get("points"),
                "grade": None,
                "removable": True,
                "program_id": program["id"],
            }
        )

    # 4학년 2학기까지는 늘 보여 주고, 그 뒤는 학생이 추가했거나 지금 다니는 학기까지 보여 준다
    count = max(REGULAR_TERMS, current + 1, max(terms, default=0) + 1)
    out_terms = []
    for i in range(count):
        t = terms.get(i, {"courses": [], "items": [], "plan_credits": 0.0, "other_credits": 0.0})
        studying = any(c.state == "in_progress" for c in t["courses"])
        state = "current" if studying else "done" if i < current else "planned"
        taken_credits = sum(c.credits for c in t["courses"])
        taken_in = {f"{c.taken_year}-{c.taken_term}" for c in t["courses"]}
        f_credits = sum(student.f_credits.get(key, 0) for key in taken_in)
        out_terms.append(
            {
                "year": i // 2 + 1,
                "term": i % 2 + 1,
                "state": state,
                "credits": t["plan_credits"] + t["other_credits"] if state == "planned" else taken_credits,
                "gpa": gpa(t["courses"], f_credits) if state == "done" else None,
                "max_credits": term_cap(student, catalog, i),
                "items": t["items"],
                # 4학년 2학기 뒤에 추가한 앞으로의 학기는 담은 것과 함께 지울 수 있다
                "deletable": i >= REGULAR_TERMS and i > current,
            }
        )
    years = [
        {"year": y, "terms": [t for t in out_terms if t["year"] == y]} for y in sorted({t["year"] for t in out_terms})
    ]
    total = result["total"]
    planned_credits = sum(t["plan_credits"] for t in terms.values())
    return {
        "kind": "main",
        "summary": {
            "gpa": result["gpa"]["value"],
            "gpa_max": 4.5,
            "earned": total["earned"],
            "in_progress": total["in_progress"],
            "planned": planned_credits,
            "required": total["required"],
            "remaining": max(0, total["required"] - total["earned"] - total["in_progress"]),
        },
        "years": years,
    }


def explore_view(roadmaps: list[dict[str, Any]], catalog: Catalog) -> dict[str, Any]:
    """탐색 로드맵: 조합마다 학년별로 들을 전공기초·전공필수를 보여준다."""
    explores = [r for r in roadmaps if r["kind"] == "explore"]
    first_years = [tuple(i["name"] for y in r["outline"] if y["year"] == 1 for i in y["items"]) for r in explores]
    shared = len(set(first_years)) <= 1
    combos = []
    for position, r in enumerate(explores):
        by_year = {y["year"]: [i["name"] for i in y["items"]] for y in r["outline"]}
        careers = []
        for unit in (r["track1"], r["track2"]):
            titles = catalog.job_titles(unit) if unit else []
            if titles:
                careers.append(titles[0])
        later = [name for year in sorted(by_year) if year >= 3 for name in by_year[year]]
        combos.append(
            {
                "label": f"{COMBO_LABELS[position % len(COMBO_LABELS)]}안",
                "letter": COMBO_LABELS[position % len(COMBO_LABELS)],
                "track1": catalog.unit_name(r["track1"]),
                "track2": catalog.unit_name(r["track2"]),
                "sections": [
                    {"title": "1학년", "shared": shared, "items": by_year.get(1, []), "note": None},
                    {
                        "title": "2학년",
                        "shared": False,
                        "items": by_year.get(2, []),
                        "note": "트랙 신청 학기 · 두 트랙 기초과목을 함께 들어요",
                    },
                    {
                        "title": "3~4학년",
                        "shared": False,
                        "items": later,
                        "note": f"졸업 후: {' · '.join(careers)}" if careers else None,
                    },
                ],
            }
        )
    return {"kind": "explore", "combos": combos}


def remove_plan_item(plan: dict[str, Any], year: int, term: int, index: int, name: str) -> dict[str, Any]:
    """계획에서 항목 하나를 뺀다. 학교가 배정하는 과목은 뺄 수 없다. 고친 계획을 새로 돌려준다."""
    terms = []
    removed = False
    for t in plan.get("terms", []):
        if (t["year"], t["term"]) != (year, term):
            terms.append(t)
            continue
        items = list(t["items"])
        if not 0 <= index < len(items) or items[index]["name"] != name:
            raise ValueError("그 항목을 찾지 못했어요. 화면을 새로 고쳐 주세요.")
        if items[index].get("assigned"):
            raise ValueError("학교가 배정하는 과목은 뺄 수 없어요.")
        items.pop(index)
        removed = True
        terms.append(
            {
                **t,
                "items": items,
                "credits": sum(i["credits"] for i in items if i["lane"] == "교과"),
                "points": sum(i.get("points") or 0 for i in items if i["lane"] != "교과"),
            }
        )
    if not removed:
        raise ValueError("그 학기의 계획을 찾지 못했어요.")
    return {**plan, "terms": terms}


def _recognized(student: Student, catalog: Catalog) -> Any:
    """트랙을 바꿨을 때, 지금 그 자리(1트랙·2트랙)에서 들은 전공 과목 중 그대로 인정되는 수를 세는 함수."""
    courses = assign_slots(student.courses, student.program, catalog)

    def count(slot: int, unit: str) -> int:
        mine = [c for c in courses if c.slot == slot and c.category in MAJOR_CATEGORIES]
        return sum(1 for c in mine if catalog.lookup(unit, c.code, c.name))

    return count


def track_change_options(student: Student, catalog: Catalog) -> dict[str, Any]:
    """트랙 바꿔보기의 고르는 칸에 넣을 것: 소속 학부의 트랙과, 들은 과목 중 그대로 인정되는 수."""
    program: Program = student.program
    count = _recognized(student, catalog)
    pool = catalog.first_track_options(student.admission_unit_id, student.day_night)
    return {
        "type": program.type,
        "track1": catalog.unit_brief(program.track1) if program.track1 else None,
        "track2": catalog.unit_brief(program.track2) if program.track2 else None,
        "division": catalog.admission_units[student.admission_unit_id]["name"],
        "options": [
            {
                "id": unit,
                "name": catalog.unit_name(unit),
                # 이 트랙을 1트랙으로, 2트랙으로 골랐을 때 각각 그대로 인정되는 과목 수
                "recognized": {"1": count(1, unit), "2": count(2, unit) if program.track2 else 0},
            }
            for unit in pool
        ],
    }


def track_change_units(student: Student, catalog: Catalog) -> dict[str, Any]:
    """2트랙으로 바꿔 볼 수 있는 다른 트랙. 소속 학부의 고르는 칸에 없는 것을 학부별로 묶는다.

    내 과정(주간·야간)의 반대쪽에만 열리는 트랙은 2트랙으로만 고를 수 있어서 여기에 나오고, 그렇다고 표시한다.
    """
    program: Program = student.program
    count = _recognized(student, catalog)
    own = set(catalog.first_track_options(student.admission_unit_id, student.day_night))
    closed = catalog.cross_only(student.day_night)
    groups: dict[str, list[dict[str, Any]]] = {}
    for unit_id in catalog.selectable_units():
        if unit_id in own or unit_id == program.track1:
            continue
        unit = catalog.units[unit_id]
        division = unit["division"] or unit["college_2027"] or unit["college"]
        groups.setdefault(division, []).append(
            {
                "id": unit_id,
                "name": unit["name"],
                # 가이드북에서 옮긴 글이라 앞에 글머리표가 붙어 있는 것이 있다
                "summary": (catalog.careers.get(unit_id, {}).get("summary") or "").lstrip("•·- ").strip() or None,
                "cross_only": unit_id in closed,
                "recognized": count(2, unit_id) if program.track2 else 0,
            }
        )
    return {
        "day_night": student.day_night,
        "groups": [
            {"division": name, "units": sorted(units, key=lambda u: u["name"])}
            for name, units in sorted(groups.items())
        ],
    }
