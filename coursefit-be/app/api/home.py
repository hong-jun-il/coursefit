"""홈 화면이 쓰는 데이터를 조립한다 (시안 2a: 졸업요건 진행 현황과 로드맵 달성률)."""

import math
from typing import Any

from app.api.views import student_brief
from app.catalog import Catalog
from app.models import Student
from app.rules import certification, progress
from app.rules.graduation import check
from app.rules.progress import term_index
from app.rules.roadmap import plan_tag


def _part(label: str, line: dict[str, Any], required: float | None = None, met: bool | None = None) -> dict[str, Any]:
    need = line["required"] if required is None else required
    got = line["earned"] + line["in_progress"]
    return {"label": label, "earned": got, "required": need, "met": got >= need if met is None else met}


def _row(
    kind: str, name: str, earned: float, in_progress: float, required: float, parts: list[dict], tag: str
) -> dict[str, Any]:
    return {
        "kind": kind,
        "name": name,
        "earned": earned,
        "in_progress": in_progress,
        "required": required,
        "parts": parts,
        # 계획 항목의 구분(1트랙, 교양 등)과 맞추는 이름. 화면에는 안내 문구에만 쓴다.
        "tag": tag,
    }


def _planned(plan: dict[str, Any] | None) -> dict[str, float]:
    """계획에 담긴 과목의 학점을 구분(1트랙, 2트랙, 전공, 교양, 자유선택)별로 더한다."""
    out: dict[str, float] = {}
    for t in (plan or {}).get("terms", []):
        for item in t["items"]:
            if item["lane"] == "교과":
                tag = plan_tag(item)
                out[tag] = out.get(tag, 0) + item["credits"]
    return out


def _breakdown(
    student: Student, result: dict[str, Any], catalog: Catalog, plan: dict[str, Any] | None
) -> list[dict[str, Any]]:
    """교과 학점을 채우는 묶음: 트랙마다, 교양, 자유선택.

    covered는 들은 학점과 계획한 학점을 더하면 기준이 채워지는지다. 계획이 없는 학생은 따지지 않는다.
    """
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
        tag = label.strip() or "전공"
        rows.append(_row("track", label + tr["name"], sub["earned"], sub["in_progress"], sub["required"], parts, tag))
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
        rows.append(_row("liberal", "교양", total["earned"], total["in_progress"], total["required"], parts, "교양"))
        counted_done += min(total["earned"], total["required"])
        counted_all += min(total["earned"] + total["in_progress"], total["required"])

    # 자유선택: 전공과 교양 기준을 채우고 남는 학점. 기준보다 더 들은 전공·교양 학점도 여기에 들어간다.
    if result["tracks"] and lib:
        all_credits = result["total"]
        need = all_credits["required"] - major_required - lib["total"]["required"]
        if need > 0:
            earned = all_credits["earned"] - counted_done
            with_now = all_credits["earned"] + all_credits["in_progress"] - counted_all
            rows.append(_row("free", "자유선택", earned, max(0.0, with_now - earned), need, [], "자유선택"))
    planned = _planned(plan)
    spill = 0.0
    for row in rows:
        row["planned"] = planned.get(row["tag"], 0.0)
        if row["kind"] != "free":
            # 기준을 넘겨 계획한 전공·교양 학점은 자유선택으로 넘어간다 (이미 들은 초과분은 자유선택에 들어 있다)
            had = row["earned"] + row["in_progress"]
            spill += max(0.0, had + row["planned"] - row["required"]) - max(0.0, had - row["required"])
    for row in rows:
        if row["kind"] == "free":
            row["planned"] += spill
        row["covered"] = plan is None or row["earned"] + row["in_progress"] + row["planned"] >= row["required"]
    return rows


def _uncovered(student: Student, plan: dict[str, Any], rows: list[dict[str, Any]]) -> dict[str, Any] | None:
    """들은 학점과 계획을 더해도 기준에 못 미치는 묶음이 있으면, 무엇을 얼마나 더 담아야 하는지 알린다."""
    row = next((r for r in rows if not r["covered"]), None)
    if row is None:
        return None
    short = row["required"] - row["earned"] - row["in_progress"] - row["planned"]
    amount = int(short) if float(short).is_integer() else short
    now = term_index(student.year, student.term)
    years = sorted({t["year"] for t in plan["terms"] if term_index(t["year"], t["term"]) > now and not t["extra"]})
    when = f"{years[0]}학년에" if len(years) == 1 else "남은 학기에"
    # 트랙은 "1트랙 모바일소프트웨어트랙"에서 트랙 이름만 쓴다
    subject = row["name"].split(" ", 1)[-1].removesuffix("트랙") if row["kind"] == "track" else row["name"]
    return {
        "title": f"{row['tag']} {amount}학점이 계획에 없어요",
        # 과목은 대부분 3학점이라 그 수로 어림한다
        "body": f"{when} {subject} 과목 {math.ceil(short / 3)}개를 담아보세요.",
        "action": {"label": "담기", "href": "/roadmap"},
    }


def _alert(student: Student, plan: dict[str, Any], rows: list[dict[str, Any]]) -> dict[str, Any] | None:
    """로드맵에서 먼저 손봐야 할 것 하나."""
    uncovered = _uncovered(student, plan, rows)
    if uncovered:
        return uncovered
    if plan["warnings"]:
        return {"title": "계획에 넣지 못한 학점이 있어요", "body": plan["warnings"][0]}
    # 4학년을 넘긴 학기에 과목을 담아 두었으면 그 학기까지 다녀야 한다 (그런 학기는 학생이 직접 추가한다)
    late = [t for t in plan["terms"] if t["year"] > 4 and any(i["lane"] == "교과" for i in t["items"])]
    if late:
        year, term = late[-1]["calendar_year"], late[-1]["calendar_term"]
        return {
            "title": "지금 계획이면 초과학기가 필요해요",
            "body": f"{year if term == 1 else year + 1}년 {8 if term == 1 else 2}월 졸업으로 계산돼요.",
        }
    return None


def _graduating_term(student: Student, plan: dict[str, Any] | None) -> dict[str, Any]:
    """졸업하는 학기: 4학년 2학기, 지금 다니는 학기, 과목을 담아 둔 가장 늦은 학기 가운데 가장 늦은 학기.

    current는 그 학기가 지금 다니는 학기인지다.
    """
    now = term_index(student.year, student.term)
    planned = [
        term_index(t["year"], t["term"])
        for t in (plan or {}).get("terms", [])
        if any(i["lane"] == "교과" for i in t["items"])
    ]
    last = max([term_index(4, 2), now, *planned])
    return {"year": last // 2 + 1, "term": last % 2 + 1, "current": last == now}


def home_view(
    student: Student,
    roadmaps: list[dict],
    catalog: Catalog,
    points: dict[str, int],
    saved_programs: list[dict[str, Any]],
) -> dict[str, Any]:
    result = check(student, catalog)
    total = result["total"]
    slots = [tr["slot"] for tr in result["tracks"]]
    main = next((r["plan"] for r in roadmaps if r["kind"] == "main"), None)
    rows = _breakdown(student, result, catalog, main)
    roadmap: dict[str, Any]
    if main:
        roadmap = {"kind": "main", **progress.timeline(student, main, saved_programs)}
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
                # 졸업심사 서류(논문, 자격증, 캡스톤 출품 등)는 졸업하는 학기에 낸다
                "submit_term": _graduating_term(student, main),
                # 트랙마다의 인증기준과, 로드맵에서 채울 것으로 보이는 항목 (트랙 졸업 인증 모달)
                "tracks": certification.tracks(student, main, catalog),
            }
            if slots
            else None,
        },
        "breakdown": rows,
        "roadmap": roadmap,
        "alert": _alert(student, main, rows) if main else None,
    }
