"""졸업요건 판정. 결과는 저장하지 않고 이수 과목과 기준표로 매번 계산한다."""

from typing import Any

from app.catalog import CATEGORY_KO, Catalog
from app.models import MAJOR_CATEGORIES, Program, Student, TakenCourse
from app.rules import liberal_basic

GRADE_POINTS = {
    "A+": 4.5,
    "A0": 4.0,
    "B+": 3.5,
    "B0": 3.0,
    "C+": 2.5,
    "C0": 2.0,
    "D+": 1.5,
    "D0": 1.0,
    "F": 0.0,
}


def _line(earned: float, in_progress: float, required: float | None) -> dict[str, Any]:
    total = earned + in_progress
    return {
        "earned": earned,
        "in_progress": in_progress,
        "required": required,
        "short": max(0, required - total) if required is not None else 0,
        "met": required is None or total >= required,
    }


def _sum(courses: list[TakenCourse], state: str) -> float:
    return sum(c.credits for c in courses if c.state == state)


def assign_slots(courses: list[TakenCourse], program: Program, catalog: Catalog) -> list[TakenCourse]:
    """귀속 트랙이 비어 있는 전공 과목을 편성표로 찾아 배정한다 (종합정보시스템 기록이 없는 경우).

    두 트랙에 모두 있는 과목은 학점이 적은 쪽에 넣는다.
    """
    tracks = {1: program.track1, 2: program.track2}
    load = {1: 0.0, 2: 0.0}
    out: list[TakenCourse] = []
    for c in courses:
        if c.slot and c.category in MAJOR_CATEGORIES:
            load[c.slot] += c.credits
    for c in courses:
        if c.slot or c.category not in MAJOR_CATEGORIES:
            out.append(c)
            continue
        found = {s: catalog.lookup(u, c.code, c.name) for s, u in tracks.items() if u}
        hits: dict[int, dict] = {s: h for s, h in found.items() if h}
        if not hits:
            out.append(c.model_copy(update={"category": "일선"}))
            continue
        basic = [s for s, h in hits.items() if h["category"] == "basic"]
        slot = basic[0] if basic else min(hits, key=lambda s: load[s])
        load[slot] += c.credits
        out.append(c.model_copy(update={"slot": slot, "category": CATEGORY_KO[hits[slot]["category"]]}))
    return out


def gpa(courses: list[TakenCourse], f_credits: float = 0) -> float | None:
    """평점 평균. 소수 셋째 자리에서 버린다. F는 이수 과목에 없으므로 학점을 따로 받아 0점으로 넣는다."""
    graded = [c for c in courses if c.state == "done" and c.grade in GRADE_POINTS]
    credits = sum(c.credits for c in graded) + f_credits
    if not credits:
        return None
    points = sum(GRADE_POINTS[c.grade or ""] * c.credits for c in graded)
    # 100을 먼저 곱해야 4.1이 4.09로 잘리지 않는다
    return int(points * 100 / credits) / 100


def _required_credits(kind: dict[str, Any], part: dict[str, Any], unit_id: str, catalog: Catalog) -> float:
    """전공필수 기준 학점. 단과대가 따로 정해 둔 학과(창의융합대학의 심화전공 21학점)는 그 값을 쓴다."""
    unit = catalog.units[unit_id]
    own = kind.get("department_required", {}).get(unit["college"]) if unit["type"] == "department" else None
    return part["required"] if own is None else own


def check(
    student: Student,
    catalog: Catalog,
    program: Program | None = None,
    courses: list[TakenCourse] | None = None,
) -> dict[str, Any]:
    program = program or student.program
    rules = catalog.rules_for(student.cohort)
    common = rules["common"]
    courses = assign_slots(courses if courses is not None else student.courses, program, catalog)

    # 전공: 이수 유형이 정한 묶음(트랙)마다 기초·필수·소계를 본다.
    tracks: list[dict[str, Any]] = []
    major_need = 0.0
    if program.status != "none" and program.track1:
        kind = rules["program_types"][program.type]
        unit_of = {1: program.track1, 2: program.track2}
        for part in kind["parts"]:
            slot, unit_id = part["slot"], unit_of[part["slot"]]
            if not unit_id:
                continue
            mine = [c for c in courses if c.slot == slot and c.category in MAJOR_CATEGORIES]
            by = {cat: [c for c in mine if c.category == cat] for cat in MAJOR_CATEGORIES}
            basic = _line(_sum(by["전기"], "done"), _sum(by["전기"], "in_progress"), part["basic"])
            shared = False
            if not basic["met"] and rules["options"]["shared_basic_counts_for_both_tracks"]:
                # 다른 트랙에 넣어 둔 전공기초가 이 트랙에서도 전공기초인 경우
                for c in courses:
                    hit = catalog.lookup(unit_id, c.code, c.name)
                    if c.category == "전기" and c.slot != slot and hit and hit["category"] == "basic":
                        shared = True
                if shared:
                    basic.update(short=0, met=True)
            required_need = _required_credits(kind, part, unit_id, catalog)
            required = _line(_sum(by["전필"], "done"), _sum(by["전필"], "in_progress"), required_need)
            subtotal = _line(_sum(mine, "done"), _sum(mine, "in_progress"), part["subtotal"])
            need = max(subtotal["short"], basic["short"] + required["short"])
            major_need += need
            tracks.append(
                {
                    "slot": slot,
                    "role": part["role"],
                    "unit_id": unit_id,
                    "name": catalog.unit_name(unit_id),
                    "basic": basic,
                    "basic_shared": shared,
                    "required": required,
                    "elective": _line(_sum(by["전선"], "done"), _sum(by["전선"], "in_progress"), None),
                    "subtotal": subtotal,
                    "need": need,
                }
            )

    # 교양: 학번에 따라 기준이 다르다.
    lib_rule = rules["liberal"]
    liberal: dict[str, Any] | None = None
    liberal_need = 0.0
    if lib_rule is not None:
        lib = [c for c in courses if c.liberal_group]
        grp = {g: [c for c in lib if c.liberal_group == g] for g in ("basic", "selective", "free")}
        areas = sorted({c.liberal_area for c in grp["selective"] if c.liberal_area})
        basic_l = _line(_sum(grp["basic"], "done"), _sum(grp["basic"], "in_progress"), lib_rule["basic"])
        # 과목 자리가 정해진 학번은 학점이 차도 빈자리가 있으면 충족이 아니다
        slots = lib_rule["basic_slots"]
        empty = liberal_basic.missing(slots, grp["basic"])
        short = max(basic_l["short"], sum(slot["credits"] for slot in empty))
        basic_l.update(short=short, met=not short, slots=len(slots), missing=[slot["name"] for slot in empty])
        sel = _line(_sum(grp["selective"], "done"), _sum(grp["selective"], "in_progress"), lib_rule["selective"])
        total_l = _line(_sum(lib, "done"), _sum(lib, "in_progress"), lib_rule["total"])
        area_short = max(0, lib_rule["areas"] - len(areas))
        liberal_need = max(total_l["short"], basic_l["short"] + max(sel["short"], area_short * 2))
        liberal = {
            "basic": basic_l,
            "selective": sel,
            "areas": {
                "earned": len(areas),
                "required": lib_rule["areas"],
                "names": areas,
                "met": area_short == 0,
            },
            "total": total_l,
            "need": liberal_need,
        }

    total = _line(_sum(courses, "done"), _sum(courses, "in_progress"), common["total_credits"])
    remaining = max(total["short"], major_need + liberal_need)
    grade = gpa(courses, sum(student.f_credits.values()))
    return {
        "program": {
            "type": program.type,
            "label": rules["program_types"][program.type]["label"],
            "status": program.status,
        },
        "total": total,
        "tracks": tracks,
        "liberal": liberal,
        "points": {
            "earned": student.points,
            "required": common["points"],
            "short": max(0, common["points"] - student.points),
            "met": student.points >= common["points"],
        },
        "gpa": {
            "value": grade,
            "required": common["min_gpa"],
            "met": grade is None or grade >= common["min_gpa"],
        },
        "remaining_credits": remaining,
        "free_credits_needed": max(0, total["short"] - major_need - liberal_need),
    }


def reclassify(student: Student, new_program: Program, catalog: Catalog) -> tuple[list[TakenCourse], list[dict]]:
    """트랙을 바꿨을 때 들은 과목의 이수구분이 어떻게 바뀌는지 계산한다.

    새 트랙 편성표에 있으면 그 구분으로, 없으면 일반선택으로 바뀐다 (학교 규정: 트랙 변경 시 기존 트랙
    전공학점은 일반선택으로 변환).
    """
    old = student.program
    old_units = {1: old.track1, 2: old.track2}
    new_units = {1: new_program.track1, 2: new_program.track2}
    out: list[TakenCourse] = []
    changes: list[dict] = []
    for c in assign_slots(student.courses, old, catalog):
        if c.category not in MAJOR_CATEGORIES or not c.slot or old_units[c.slot] == new_units[c.slot]:
            out.append(c)
            continue
        hit = catalog.lookup(new_units[c.slot], c.code, c.name)
        other = 2 if c.slot == 1 else 1
        other_hit = catalog.lookup(new_units[other], c.code, c.name)
        if hit:
            new = c.model_copy(update={"category": CATEGORY_KO[hit["category"]]})
        else:
            new = c.model_copy(update={"category": "일선", "slot": None})
        out.append(new)
        if new.category != c.category:
            changes.append(
                {
                    "code": c.code,
                    "name": c.name,
                    "credits": c.credits,
                    "taken_year": c.taken_year,
                    "taken_term": c.taken_term,
                    "from": c.category,
                    "to": new.category,
                    "movable_to": other if (not hit and other_hit) else None,
                    "movable_category": CATEGORY_KO[other_hit["category"]] if (not hit and other_hit) else None,
                }
            )
    return out, changes


def simulate(student: Student, new_program: Program, catalog: Catalog) -> dict[str, Any]:
    courses, changes = reclassify(student, new_program, catalog)
    old = student.program
    changed_slots = [
        s for s, a, b in ((1, old.track1, new_program.track1), (2, old.track2, new_program.track2)) if a != b
    ]
    changed_keys = {(c["code"], c["name"], c["taken_year"], c["taken_term"]) for c in changes}
    # 바뀌는 트랙에 속한 전공 과목 중 구분이 그대로인 것
    unchanged = [
        {
            "code": c.code,
            "name": c.name,
            "credits": c.credits,
            "taken_year": c.taken_year,
            "taken_term": c.taken_term,
            "category": c.category,
        }
        for c in assign_slots(student.courses, old, catalog)
        if c.slot in changed_slots
        and c.category in MAJOR_CATEGORIES
        and (c.code, c.name, c.taken_year, c.taken_term) not in changed_keys
    ]
    return {
        "before": check(student, catalog),
        "after": check(student, catalog, new_program, courses),
        "changes": changes,
        "unchanged": unchanged,
        "changed_slots": changed_slots,
    }
