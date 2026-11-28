"""단계 화면이 쓰는 데이터를 조립한다. 화면 하나가 API 하나만 부르면 되도록 묶었다."""

from typing import Any

from fastapi import HTTPException

from app.catalog import Catalog
from app.models import MAJOR_CATEGORIES, Onboarding, Program, Student
from app.rules import draft, interest
from app.rules.graduation import check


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
            "short": catalog.rules["program_types"][p.type]["short"],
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


def _topic(word: str) -> str:
    """받침에 맞춰 '은/는'을 붙인다."""
    return word + ("은" if (ord(word[-1]) - 0xAC00) % 28 else "는")


def day_night_note(student: Student, catalog: Catalog) -> str | None:
    """주·야 교차 선택 기준 안내 (학사안내 '트랙 선택'). 1트랙 후보는 first_track_options에서 이미 걸러진다."""
    if student.day_night == "야간":
        return "야간 학생은 야간에 설치된 트랙만 고를 수 있어요. 주간에만 열리는 트랙은 제2트랙으로만 고를 수 있어요."
    hidden = [catalog.units[u]["name"] for u in catalog.first_track_hidden(student.admission_unit_id, "주간")]
    if not hidden:
        return None
    return f"{_topic(', '.join(hidden))} 야간에만 열려서 제2트랙으로만 고를 수 있어요."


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
        ] + [{"name": a.name, "tag": a.kind, "value": a.note} for a in student.activities if a.related_units]
        options = catalog.first_track_options(student.admission_unit_id, student.day_night)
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
            "first_track_count": len(catalog.first_track_options(student.admission_unit_id, student.day_night)),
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
            "day_night_note": day_night_note(student, catalog),
            "interest_note": "유형과 트랙의 연결은 학교 공식 자료가 아니라 이 서비스가 만든 기준이에요.",
        }
    if step == "direction":
        first = _first_track(student, ob, catalog)
        linked = interest.second_track_groups(first, catalog)
        directions = [
            ("deepen", "깊게", "전공 심화", "같은 학부에서 비슷한 분야를 하나 더 해요"),
            ("widen", "넓게", "전공 확대", "같은 단과대에서 다른 분야를 더해요"),
            ("mix", "섞기", "전공 융합", "다른 단과대 트랙과 합쳐요"),
        ]
        first_name = catalog.units[first]["name"]
        return {
            "track1": catalog.unit_brief(first),
            "options": [
                {
                    "id": kind,
                    "label": label,
                    "tag": tag,
                    "desc": desc,
                    "examples": [u["name"].removesuffix("트랙") for u in linked["groups"][kind][:2]],
                }
                for kind, label, tag, desc in directions
            ],
            "selected": ob.direction,
            "source": f"예시는 2026 트랙가이드북의 {first_name} 연계트랙 추천이에요." if linked["verified"] else None,
        }
    if step == "track2":
        first = _first_track(student, ob, catalog)
        linked = interest.second_track_groups(first, catalog)
        everything = [catalog.unit_brief(u) for u in catalog.selectable_units() if u != first]
        return {
            "track1": catalog.unit_brief(first),
            **linked,
            "all": everything,
            # 방향을 먼저 고른 갈래는 그 방향의 후보를 목록으로, 1학년 수료 갈래는 탭으로 보여준다.
            "mode": "tabs" if ob.branch == "first_year_done" else "list",
            "direction": ob.direction,
            "selected": ob.track2_ids,
            "max": _track2_max(ob),
            "day_night_note": day_night_note(student, catalog),
        }
    if step == "browse":
        cards = interest.browse(student, catalog)
        return {
            "admission_unit": au["name"],
            "whole_school": au["kind"] == "undeclared",
            "candidates": cards,
            "selected": ob.browse_ids,
            "max": 3,
            "day_night_note": day_night_note(student, catalog),
        }
    if step == "combos":
        combos = []
        for i, first in enumerate(ob.browse_ids):
            linked = interest.second_track_groups(first, catalog)
            seconds = [u for kind in ("mix", "widen", "deepen") for u in linked["groups"][kind]]
            combos.append(
                {
                    "label": f"{'ABC'[i]}안",
                    "track1": catalog.unit_brief(first),
                    # 가이드북의 추천 1순위를 먼저 붙인다 (순위를 확인한 트랙만 '추천 1순위'라고 부른다).
                    "track2": seconds[0] if seconds else None,
                    "recommended": bool(seconds) and linked["verified"],
                    "options": seconds,
                }
            )
        everything = [catalog.unit_brief(u) for u in catalog.selectable_units()]
        return {"combos": combos, "all": everything}
    if step == "draft":
        program = planned_program(student, ob, catalog)
        labels = {f["id"]: f["label"] for f in catalog.career_fields}
        basis = [labels[f] for f in ob.interest_fields if f in labels]
        if not basis and ob.test.answers:
            basis = [t["label"] for t in interest.test_result(ob.test, catalog)["top"]]
        result = draft.plan(student, catalog, program)
        return {
            "plan": result,
            "basis": basis,
            "check": check(student, catalog, program),
            # 1학년 수료 갈래는 남은 학년이 길어서 학년별로 줄여 보여준다 (5b-4).
            "yearly": draft.yearly(result) if ob.branch == "first_year_done" else None,
        }
    raise HTTPException(status_code=404, detail="없는 단계예요.")
