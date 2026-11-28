"""단계 화면이 쓰는 데이터를 조립한다. 화면 하나가 API 하나만 부르면 되도록 묶었다."""

from typing import Any

from fastapi import HTTPException

from app.catalog import Catalog
from app.models import MAJOR_CATEGORIES, Onboarding, Program, Student
from app.rules import draft, interest
from app.rules.graduation import check

BRANCH_LABEL = {
    "confirmed": "트랙 확정",
    "freshman": "새내기",
    "first_year_done": "1학년 수료 · 트랙 선택 직전",
    "undeclared": "상상력인재학부 새내기",
    "dept_major": "학과·전공 소속 새내기",
}


def student_brief(student: Student, catalog: Catalog) -> dict[str, Any]:
    au = catalog.admission_units[student.admission_unit_id]
    p = student.program
    return {
        "id": student.id,
        "name": student.name,
        "cohort": student.cohort,
        "day_night": student.day_night,
        "admission_unit": {"id": au["id"], "name": au["name"], "kind": au["kind"]},
        "year": student.year,
        "term": student.term,
        "program": {
            "type": p.type,
            "label": catalog.rules["program_types"][p.type]["label"],
            "summary": catalog.rules["program_types"][p.type]["summary"],
            "status": p.status,
            "track1": catalog.unit_brief(p.track1) if p.track1 else None,
            "track2": catalog.unit_brief(p.track2) if p.track2 else None,
        },
    }


def planned_program(student: Student, ob: Onboarding, catalog: Catalog) -> Program:
    """온보딩에서 고른 내용으로 계산에 쓸 이수 유형과 트랙을 정한다."""
    if ob.branch == "confirmed":
        return student.program
    if ob.branch == "dept_major":
        own = catalog.admission_units[student.admission_unit_id]["unit_ids"][0]
        if ob.single or not ob.track2_ids:
            return Program(type="intensive", track1=own, status="planned")
        return Program(type="conv1", track1=own, track2=ob.track2_ids[0], status="planned")
    if not ob.track1:
        raise HTTPException(status_code=409, detail="1트랙을 먼저 골라 주세요.")
    return Program(type="conv1", track1=ob.track1, track2=ob.track2_ids[0] if ob.track2_ids else None, status="planned")


DAY_NIGHT_NOTE = (
    "야간 학생은 야간 트랙만 고르는 것이 원칙이에요 (제2트랙은 교차 선택 예외가 있어요). "
    "어느 트랙이 야간에 열리는지는 아직 자료가 없어 목록을 걸러 내지 못했어요. 학부 공지를 확인하세요."
)


def day_night_note(student: Student) -> str | None:
    """주야 구분: 학교 규정은 확인했지만 트랙별 야간 개설 여부 자료가 없어 안내만 한다."""
    return DAY_NIGHT_NOTE if student.day_night == "야간" else None


def _counts(student: Student) -> dict[str, Any]:
    done = [c for c in student.courses if c.state == "done"]
    now = [c for c in student.courses if c.state == "in_progress"]
    return {
        "courses": len(done),
        "credits": sum(c.credits for c in done),
        "in_progress_courses": len(now),
        "in_progress_credits": sum(c.credits for c in now),
    }


def _track2_max(ob: Onboarding) -> int:
    return 3 if ob.branch in ("freshman", "undeclared") else 1


def _first_track(student: Student, ob: Onboarding, catalog: Catalog) -> str:
    if ob.branch == "dept_major":
        return catalog.admission_units[student.admission_unit_id]["unit_ids"][0]
    if not ob.track1:
        raise HTTPException(status_code=409, detail="1트랙을 먼저 골라 주세요.")
    return ob.track1


def step_view(step: str, student: Student, ob: Onboarding, catalog: Catalog) -> dict[str, Any]:
    au = catalog.admission_units[student.admission_unit_id]
    if step == "summary":
        return {
            "counts": _counts(student),
            "student": student_brief(student, catalog),
            "check": check(student, catalog),
        }
    if step == "analysis":
        evidence = [
            {"name": c.name, "tag": "전공기초" if c.category == "전기" else "전공선택", "value": c.grade}
            for c in student.courses
            if c.category in MAJOR_CATEGORIES
        ] + [{"name": a.name, "tag": a.kind, "value": a.note} for a in student.activities]
        options = catalog.first_track_options(student.admission_unit_id)
        has_condition = any(catalog.units[u]["restriction"] == "cs_condition" for u in options)
        return {
            "counts": _counts(student),
            "evidence": evidence,
            "admission_unit": au["name"],
            "condition_note": "컴퓨터공학부 트랙은 트랙기초 과목에서 일정 수준 이상 성취해야 고를 수 있어요 "
            "(2023학년도 신입생부터). 구체적인 기준은 학부 공지를 확인하세요."
            if has_condition
            else None,
        }
    if step == "rules":
        own = au["unit_ids"][0] if au["kind"] in ("department", "major") else None
        return {
            "admission_unit": {"name": au["name"], "kind": au["kind"]},
            "first_track_count": len(catalog.first_track_options(student.admission_unit_id)),
            "own_unit": catalog.unit_brief(own) if own else None,
            "way": ob.way,
            "single": ob.single,
        }
    if step == "interest":
        return {
            "fields": catalog.career_fields,
            "selected": ob.interest_fields,
            "unknown": ob.interest_unknown,
        }
    if step == "test":
        return {
            "questions": catalog.test["questions"],
            "choices": catalog.test["choices"],
            "answers": ob.test.answers,
            "result": interest.test_result(ob.test, catalog),
            "note": catalog.test["meta"]["note"],
        }
    if step == "track1":
        if ob.branch == "first_year_done":
            types: list[dict] = []
            mode, cards = "grades", interest.by_grades(student, catalog)
        elif ob.way == "browse":
            types = []
            mode, cards = "browse", interest.browse(student, catalog)
        else:
            mode, cards = "test", interest.by_test(student, ob, catalog)
            types = interest.test_result(ob.test, catalog)["top"]
        top = cards if mode == "browse" else cards[:3]
        scope = "학교 전체 학부" if au["kind"] == "undeclared" else f"{au['name']} {len(cards)}개 트랙"
        return {
            "mode": mode,
            "types": types,
            "scope": scope,
            "candidates": top,
            "rest": [] if mode == "browse" else cards[3:],
            "selected": ob.track1,
            "day_night_note": day_night_note(student),
            "interest_note": "유형과 트랙의 연결은 학교 공식 자료가 아니라 이 서비스가 만든 기준이에요.",
        }
    if step == "track2":
        first = _first_track(student, ob, catalog)
        linked = interest.second_track_groups(first, catalog)
        everything = [catalog.unit_brief(u) for u in catalog.selectable_units() if u != first]
        return {
            "track1": catalog.unit_brief(first),
            **linked,
            "all": everything,
            "selected": ob.track2_ids,
            "max": _track2_max(ob),
            "day_night_note": day_night_note(student),
            "source": "2026 트랙가이드북의 연계트랙 추천이에요."
            if linked["verified"]
            else "가이드북에 이름이 나온 트랙을 소속 기준으로 나눈 것이에요. 추천 순위는 확인하지 못했어요.",
        }
    if step == "picks":
        first = _first_track(student, ob, catalog)
        careers = {
            r["id"]: r["career"]
            for rows in interest.second_track_groups(first, catalog)["groups"].values()
            for r in rows
        }
        return {
            "combos": [
                {
                    "label": f"{'ABC'[i]}안",
                    "track1": catalog.unit_brief(first),
                    "track2": catalog.unit_brief(t2),
                    "career": careers.get(t2),
                    "outline": draft.outline(first, t2, catalog),
                }
                for i, t2 in enumerate(ob.track2_ids)
            ]
        }
    if step == "draft":
        program = planned_program(student, ob, catalog)
        labels = {f["id"]: f["label"] for f in catalog.career_fields}
        basis = [labels[f] for f in ob.interest_fields if f in labels]
        if not basis and ob.test.answers:
            basis = [t["label"] for t in interest.test_result(ob.test, catalog)["top"]]
        return {
            "plan": draft.plan(student, catalog, program),
            "basis": basis,
            "check": check(student, catalog, program),
        }
    raise HTTPException(status_code=404, detail="없는 단계예요.")
