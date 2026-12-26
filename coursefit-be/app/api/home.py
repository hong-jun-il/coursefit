"""홈 화면이 쓰는 데이터를 조립한다 (시안 2a: 졸업요건 진행 현황과 로드맵 달성률)."""

import math
from typing import Any

from app.api.views import student_brief
from app.catalog import Catalog
from app.models import Student
from app.rules import certification, progress
from app.rules.graduation import check
from app.rules.plan_requirements import with_plan
from app.rules.progress import term_index
from app.rules.settle import ahead, statuses

# 세부 요건의 짧은 이름을 안내 문구에 쓸 이름으로
PART_NAME = {
    "기초": "전공기초",
    "필수": "전공필수",
    "필교": "교양필수",
    "선택필수": "선택필수교양",
    "분야": "선택필수교양",
}


def _part(label: str, line: dict[str, Any], required: float | None = None) -> dict[str, Any]:
    need = line["required"] if required is None else required
    got = line["earned"] + line["in_progress"]
    return {"label": label, "earned": got, "required": need, "met": got >= need}


def _row(
    kind: str, name: str, earned: float, in_progress: float, required: float, left: float, parts: list[dict], tag: str
) -> dict[str, Any]:
    return {
        "kind": kind,
        "name": name,
        "earned": earned,
        "in_progress": in_progress,
        "required": required,
        "left": left,
        "parts": parts,
        # 짧은 이름(1트랙, 교양 등). 화면에는 안내 문구에만 쓴다.
        "tag": tag,
    }


def _breakdown(result: dict[str, Any]) -> list[dict[str, Any]]:
    """교과 학점을 채우는 묶음: 트랙마다, 교양, 자유선택.

    left는 앞으로 더 들어야 할 학점이다. 합계가 차도 필수나 선택필수 분야가 모자라면 그만큼 남는다.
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
        done, now = sub["earned"], sub["in_progress"]
        rows.append(_row("track", label + tr["name"], done, now, sub["required"], tr["need"], parts, tag))
        counted_done += min(sub["earned"], sub["required"])
        counted_all += min(sub["earned"] + sub["in_progress"], sub["required"])
        major_required += sub["required"]

    lib = result["liberal"]
    if lib:
        total, areas = lib["total"], lib["areas"]
        # 필교: 교양필수 (시안 2h). 학점이 차도 정해진 과목이 빠지면 충족이 아니어서, 무엇이 빠졌는지 함께 준다
        basic = lib["basic"]
        parts = [{**_part("필교", basic), "met": basic["met"], "missing": basic["missing"]}]
        if lib["selective"]["required"]:  # 선택필수교양이 없던 학번(17·18학번)에는 보이지 않는다
            parts.append(_part("선택필수", lib["selective"]))
        if not areas["met"]:
            # 학점을 다 채워도 분야가 모자라면 충족이 아니다. 무엇이 모자란지 보이게 모자랄 때만 적는다
            parts.append(
                {"label": "분야", "earned": areas["earned"], "required": areas["required"], "met": areas["met"]}
            )
        free_need = total["required"] - lib["basic"]["required"] - lib["selective"]["required"]
        if free_need > 0:
            # 필교와 선택필수 기준을 채우고 남는 교양 학점 (기준보다 더 들은 학점도 여기에 들어간다)
            counted = sum(min(x["earned"] + x["in_progress"], x["required"]) for x in (lib["basic"], lib["selective"]))
            rest = total["earned"] + total["in_progress"] - counted
            parts.append({"label": "자율", "earned": rest, "required": free_need, "met": rest >= free_need})
        done, now = total["earned"], total["in_progress"]
        rows.append(_row("liberal", "교양", done, now, total["required"], lib["need"], parts, "교양"))
        counted_done += min(total["earned"], total["required"])
        counted_all += min(total["earned"] + total["in_progress"], total["required"])

    # 자유선택: 전공과 교양 기준을 채우고 남는 학점. 기준보다 더 들은 전공·교양 학점도 여기에 들어간다.
    if result["tracks"] and lib:
        all_credits = result["total"]
        need = all_credits["required"] - major_required - lib["total"]["required"]
        if need > 0:
            earned = all_credits["earned"] - counted_done
            with_now = all_credits["earned"] + all_credits["in_progress"] - counted_all
            now = max(0.0, with_now - earned)
            rows.append(_row("free", "자유선택", earned, now, need, max(0.0, need - earned - now), [], "자유선택"))
    return rows


def _uncovered(student: Student, plan: dict[str, Any], after: list[dict[str, Any]]) -> dict[str, Any] | None:
    """로드맵대로 들어도 학점이 남는 묶음이 있으면, 무엇을 얼마나 더 담아야 하는지 알린다.

    after는 로드맵대로 모두 들었을 때의 묶음이다.
    """
    row = next((r for r in after if r["left"]), None)
    if row is None:
        return None
    short = row["left"]
    amount = int(short) if float(short).is_integer() else short
    # 모자란 것이 한 가지면 무엇인지까지 적는다. 합계가 차 있으면 아무 과목이나 담아서는 채워지지 않는다
    lacking = {PART_NAME.get(p["label"], "") for p in row["parts"] if not p["met"]}
    kind = lacking.pop() if len(lacking) == 1 else ""
    areas = next((p["required"] - p["earned"] for p in row["parts"] if p["label"] == "분야"), 0)
    # 과목은 대부분 3학점이라 그 수로 어림한다. 분야는 하나에 한 과목씩 필요하다
    count = max(math.ceil(short / 3), areas)
    now = term_index(student.year, student.term)
    years = sorted({t["year"] for t in plan["terms"] if term_index(t["year"], t["term"]) > now and not t["extra"]})
    when = f"{years[0]}학년 로드맵에" if len(years) == 1 else "남은 학기 로드맵에"
    if row["kind"] == "track":
        # 트랙은 "1트랙 모바일소프트웨어트랙"에서 트랙 이름만 쓴다
        subject = f"{row['name'].split(' ', 1)[-1].removesuffix('트랙')} {kind}".rstrip()
    else:
        subject = kind or row["name"]
    return {
        "title": f"{row['tag']} {amount}학점이 로드맵에 없어요",
        "body": f"{when} {subject} 과목 {count}개를 채워야 해요.",
        "action": {"label": "과목 고르기", "href": "/roadmap"},
    }


def _alert(student: Student, plan: dict[str, Any], after: list[dict[str, Any]]) -> dict[str, Any] | None:
    """로드맵에서 먼저 손봐야 할 것 하나."""
    uncovered = _uncovered(student, plan, after)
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
    rows = _breakdown(result)
    # 로드맵대로 들었을 때. 지난 학기에 못 들은 과목은 앞으로 들을 학점으로 세지 않는다
    after = _breakdown(with_plan(student, ahead(student, main), catalog)) if main else []
    for i, row in enumerate(rows):
        row["covered"] = not after or not after[i]["left"]  # 확정 로드맵이 없는 학생은 따지지 않는다
    roadmap: dict[str, Any]
    if main:
        met = {place for place, status in statuses(student, main).items() if status == "met"}
        roadmap = {"kind": "main", **progress.timeline(student, main, saved_programs, met)}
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
            # left: 앞으로 더 들어야 할 학점. 합계가 차도 필수나 분야가 모자라면 그만큼 남는다
            "credits": {
                "earned": total["earned"] + total["in_progress"],
                "required": total["required"],
                "left": result["remaining_credits"],
            },
            # saved: 담아 둔 비교과 프로그램을 마치면 받을 포인트
            "points": {"earned": points["earned"], "required": points["required"], "saved": points["saved"]},
            "gpa": result["gpa"],
            # 트랙 졸업 인증(졸업종합시험·논문 등)은 트랙마다 따로 통과해야 한다.
            "certs": {
                "done": sum(1 for s in slots if s in student.certified_slots),
                "total": len(slots),
                "missing": [s for s in slots if s not in student.certified_slots],
                # 졸업심사 서류(논문, 자격증, 캡스톤 출품 등)는 졸업하는 학기에 낸다
                "submit_term": progress.graduating_term(student, main),
                # 트랙마다의 인증기준과, 로드맵에서 채울 것으로 보이는 항목 (트랙 졸업 인증 모달)
                "tracks": certification.tracks(student, main, catalog),
            }
            if slots
            else None,
        },
        "breakdown": rows,
        "roadmap": roadmap,
        "alert": _alert(student, main, after) if main else None,
    }
