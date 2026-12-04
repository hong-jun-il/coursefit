"""홈 화면이 쓰는 데이터를 조립한다 (시안 6b: 졸업요건 진행 현황과 로드맵 달성률)."""

from typing import Any

from app.api.views import student_brief
from app.catalog import Catalog
from app.models import Student
from app.rules import progress
from app.rules.graduation import check


def _part(label: str, line: dict[str, Any], required: float | None = None, met: bool | None = None) -> dict[str, Any]:
    need = line["required"] if required is None else required
    got = line["earned"] + line["in_progress"]
    return {"label": label, "earned": got, "required": need, "met": got >= need if met is None else met}


def _row(kind: str, name: str, earned: float, in_progress: float, required: float, parts: list[dict]) -> dict[str, Any]:
    return {
        "kind": kind,
        "name": name,
        "earned": earned,
        "in_progress": in_progress,
        "required": required,
        "parts": parts,
    }


def _breakdown(student: Student, result: dict[str, Any], catalog: Catalog) -> list[dict[str, Any]]:
    """교과 학점을 채우는 묶음: 트랙마다, 교양, 자유선택."""
    rows: list[dict[str, Any]] = []
    counted_done = counted_all = major_required = 0.0
    for tr in result["tracks"]:
        sub, basic, req = tr["subtotal"], tr["basic"], tr["required"]
        elective_need = sub["required"] - basic["required"] - req["required"]
        basic_part = _part("기초", basic)
        if tr["basic_shared"]:
            # 다른 트랙에 넣은 전공기초가 이 트랙에서도 인정되는 경우
            basic_part.update(earned=basic["required"], met=True)
        parts = [basic_part, _part("필수", req), _part("선택", tr["elective"], elective_need)]
        label = f"{tr['slot']}트랙 " if len(result["tracks"]) > 1 else ""
        rows.append(_row("track", label + tr["name"], sub["earned"], sub["in_progress"], sub["required"], parts))
        counted_done += min(sub["earned"], sub["required"])
        counted_all += min(sub["earned"] + sub["in_progress"], sub["required"])
        major_required += sub["required"]

    lib = result["liberal"]
    if lib:
        total = lib["total"]
        parts = [_part("필수", lib["basic"]), _part("선택필수", lib["selective"])]
        free_need = total["required"] - lib["basic"]["required"] - lib["selective"]["required"]
        if free_need > 0:
            # 필수와 선택필수 기준을 채우고 남는 교양 학점 (기준보다 더 들은 학점도 여기에 들어간다)
            counted = sum(min(x["earned"] + x["in_progress"], x["required"]) for x in (lib["basic"], lib["selective"]))
            rest = total["earned"] + total["in_progress"] - counted
            parts.append({"label": "자율", "earned": rest, "required": free_need, "met": rest >= free_need})
        rows.append(_row("liberal", "교양", total["earned"], total["in_progress"], total["required"], parts))
        counted_done += min(total["earned"], total["required"])
        counted_all += min(total["earned"] + total["in_progress"], total["required"])

    # 자유선택: 전공과 교양 기준을 채우고 남는 학점. 기준보다 더 들은 전공·교양 학점도 여기에 들어간다.
    if result["tracks"] and lib:
        all_credits = result["total"]
        need = all_credits["required"] - major_required - lib["total"]["required"]
        if need > 0:
            earned = all_credits["earned"] - counted_done
            with_now = all_credits["earned"] + all_credits["in_progress"] - counted_all
            rows.append(_row("free", "자유선택", earned, max(0.0, with_now - earned), need, []))
    return rows


def _alert(plan: dict[str, Any]) -> dict[str, str] | None:
    """로드맵에서 먼저 손봐야 할 것 하나."""
    if plan["warnings"]:
        return {"title": "계획에 넣지 못한 학점이 있어요", "body": plan["warnings"][0]}
    grad = plan["graduation"]
    if grad["delayed"]:
        return {
            "title": "지금 계획이면 초과학기가 필요해요",
            "body": f"{grad['year']}년 {grad['month']}월 졸업으로 계산돼요.",
        }
    return None


def home_view(student: Student, roadmaps: list[dict], catalog: Catalog, points: dict[str, int]) -> dict[str, Any]:
    result = check(student, catalog)
    total = result["total"]
    slots = [tr["slot"] for tr in result["tracks"]]
    main = next((r["plan"] for r in roadmaps if r["kind"] == "main"), None)
    roadmap: dict[str, Any]
    if main:
        roadmap = {"kind": "main", **progress.timeline(student, main)}
    else:
        roadmap = {
            "kind": "explore",
            "combos": [
                {"track1": catalog.unit_name(r["track1"]), "track2": catalog.unit_name(r["track2"])}
                for r in roadmaps
                if r["kind"] == "explore"
            ],
        }
    return {
        "student": student_brief(student, catalog),
        "requirements": {
            "credits": {"earned": total["earned"] + total["in_progress"], "required": total["required"]},
            # saved: 담아 둔 비교과 프로그램을 마치면 받을 포인트
            "points": {"earned": points["earned"], "required": points["required"], "saved": points["saved"]},
            "gpa": result["gpa"],
            # 트랙 졸업 인증(졸업종합시험·논문 등)은 트랙마다 따로 통과해야 한다.
            "certs": {
                "done": sum(1 for s in slots if s in student.certified_slots),
                "total": len(slots),
                "missing": [s for s in slots if s not in student.certified_slots],
            }
            if slots
            else None,
        },
        "breakdown": _breakdown(student, result, catalog),
        "roadmap": roadmap,
        "alert": _alert(main) if main else None,
    }
