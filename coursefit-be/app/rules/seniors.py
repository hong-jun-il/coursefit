"""선배 로드맵: 학생이 공개한 로드맵을 다른 학생에게 보여 주고, 보는 학생의 로드맵과 견준다.

공개는 학생이 공개 설정에서 직접 켠다. 공개하는 내용은 학기별 항목(과목, 비교과, 자격증, 교외 활동)과
학생이 켠 진로 정보뿐이다. 이름과 학번은 넣지 않고, 성적은 "과목별 성적"을 켰을 때만 넣는다.
"""

from collections import Counter
from collections.abc import Callable
from datetime import datetime, timedelta, timezone
from typing import Any

from app.catalog import norm
from app.models import Program, Student
from app.rules.progress import term_index

KST = timezone(timedelta(hours=9))
OUTCOMES = ("재학 중", "취업", "진학", "기타")
SCOPES = ("all", "division", "combo")
LANES = ("교과", "비교과", "자격증", "교외")
# 랭킹 카드의 "주요 활동"은 종류마다 하나씩 먼저 뽑는다 (시안 4b)
ACTIVITY_ORDER = ("자격증", "비교과", "교외")
ACTIVITY_SHOWN = 3
DEFAULT_SHOW = {"outcome": True, "company": True, "role": True, "grades": False}
# 초안이 과목을 특정하지 못해 학점·포인트 자리만 잡아 둔 항목 (rules/draft.py). 공개하지도, 견주지도 않는다.
PLACEHOLDERS = {"교양필수", "선택필수교양", "자유선택", "비교과 프로그램"}


# ---------- 공개할 내용 ----------
def lane_of(item: dict[str, Any]) -> str:
    """로드맵 항목의 종류. 학점이 있으면 교과, 아니면 비교과·자격증·교외 중 하나다."""
    if item.get("credits") is not None:
        return "교과"
    return item["tag"] if item.get("tag") in LANES else "교외"


def placeholder(item: dict[str, Any]) -> bool:
    return item.get("kind") == "plan" and not item.get("code") and item["name"] in PLACEHOLDERS


def snapshot(view: dict[str, Any], program: Program, grades: bool) -> dict[str, Any]:
    """공개할 학기별 항목. view는 rules.roadmap.main_view의 결과다.

    과목에는 담을 때 찾을 트랙(unit_id)을 붙인다. 성적은 grades일 때 지난 학기 과목에만 넣는다.
    """
    track = {1: program.track1, 2: program.track2, "1트랙": program.track1, "2트랙": program.track2}
    terms = []
    for year in view["years"]:
        for t in year["terms"]:
            items = []
            for it in t["items"]:
                if placeholder(it):
                    continue
                lane = lane_of(it)
                row: dict[str, Any] = {"lane": lane, "name": it["name"], "tag": it["tag"]}
                if lane == "교과":
                    row["code"] = it.get("code")
                    row["credits"] = it["credits"]
                    row["unit_id"] = track.get(it.get("slot")) or track.get(it["tag"])
                    if grades and t["state"] == "done" and it.get("grade"):
                        row["grade"] = it["grade"]
                elif lane == "교외" and it.get("activity"):
                    row["activity"] = it["activity"]
                elif lane == "비교과" and it.get("program_id") is not None:
                    row["program_id"] = it["program_id"]
                items.append(row)
            if items:
                terms.append({"year": t["year"], "term": t["term"], "items": items})
    return {"terms": terms}


# ---------- 견주기 ----------
def _course_keys(code: str | None, name: str) -> set[str]:
    return {k for k in (code, norm(name)) if k}


def holdings(student: Student, view: dict[str, Any] | None) -> dict[str, set[str]]:
    """보는 학생이 가진 것: 들은 과목, 계획에 담은 것, 담아 둔 비교과. 종류마다 이름(과목은 코드도)을 모은다."""
    have: dict[str, set[str]] = {lane: set() for lane in LANES}
    for c in student.courses:
        have["교과"] |= _course_keys(c.code, c.name)
    for year in (view or {}).get("years", []):
        for t in year["terms"]:
            for it in t["items"]:
                if placeholder(it):
                    continue
                lane = lane_of(it)
                if lane == "교과":
                    have["교과"] |= _course_keys(it.get("code"), it["name"])
                else:
                    have[lane].add(norm(it["name"]))
    return have


def has(item: dict[str, Any], have: dict[str, set[str]]) -> bool:
    if item["lane"] == "교과":
        return bool(_course_keys(item.get("code"), item["name"]) & have["교과"])
    return norm(item["name"]) in have[item["lane"]]


def similarity(data: dict[str, Any], have: dict[str, set[str]]) -> int:
    """선배가 들었거나 담은 과목 가운데 내 로드맵에도 있는 과목의 비율(%)."""
    courses = [it for t in data["terms"] for it in t["items"] if it["lane"] == "교과"]
    if not courses:
        return 0
    return round(100 * sum(has(it, have) for it in courses) / len(courses))


def missing_count(data: dict[str, Any], have: dict[str, set[str]]) -> int:
    return sum(not has(it, have) for t in data["terms"] for it in t["items"])


def compare(
    data: dict[str, Any],
    have: dict[str, set[str]],
    current: tuple[int, int],
    takeable: Callable[[dict[str, Any]], bool],
) -> dict[str, Any]:
    """상세 화면의 학기들: 항목마다 내게 있는지와 담을 수 있는지, 학기마다 없는 항목 수.

    current는 보는 학생의 지금 학기다. takeable은 내게 없는 항목을 내 로드맵에 담을 수 있는지 본다.
    """
    terms = []
    for t in data["terms"]:
        items = []
        for index, it in enumerate(t["items"]):
            row = {k: it.get(k) for k in ("lane", "name", "tag", "credits", "grade")}
            mine = has(it, have)
            items.append({**row, "index": index, "have": mine, "takeable": not mine and takeable(it)})
        terms.append(
            {
                "year": t["year"],
                "term": t["term"],
                "current": (t["year"], t["term"]) == current,
                "courses": sum(it["lane"] == "교과" for it in items),
                "activities": sum(it["lane"] != "교과" for it in items),
                "missing": sum(not it["have"] for it in items),
                "items": items,
            }
        )
    return {
        "terms": terms,
        "missing": sum(t["missing"] for t in terms),
        "similarity": similarity(data, have),
    }


def activities(data: dict[str, Any]) -> dict[str, Any]:
    """랭킹 카드의 주요 활동: 자격증, 비교과, 교외에서 하나씩 먼저 뽑고 모자라면 앞에서부터 채운다."""
    found = [(it["lane"], it["name"]) for t in data["terms"] for it in t["items"] if it["lane"] != "교과"]
    picked: list[tuple[str, str]] = []
    for lane in ACTIVITY_ORDER:
        first = next((a for a in found if a[0] == lane), None)
        if first:
            picked.append(first)
    for a in found:
        if len(picked) >= ACTIVITY_SHOWN:
            break
        if a not in picked:
            picked.append(a)
    shown = picked[:ACTIVITY_SHOWN]
    return {"items": [{"lane": lane, "name": name} for lane, name in shown], "more": len(found) - len(shown)}


# ---------- 카드에 보이는 진로 ----------
def card(
    cohort: int, outcome: str, career: dict[str, Any], show: dict[str, bool], year: int, term: int
) -> dict[str, Any]:
    """후배에게 보이는 머리말: "21학번 선배", 배지, 진로 한두 줄. 학생이 켠 것만 넣는다.

    진학은 학교와 전공을 "취업한 기업명", "직무" 스위치에 맞춰 보여준다 (시안 4f-2).
    기업명을 끄면 업종만 보여준다 (시안 4f).
    """
    badge: str | None = None
    lines: list[str] = []
    company_shown = False
    if show.get("outcome", True):
        if outcome == "재학 중":
            lines = [f"{year}학년 {term}학기 재학 중"]
        elif outcome == "취업":
            badge = "취업"
            company_shown = bool(show.get("company") and career.get("company"))
            place = career.get("company") if company_shown else career.get("industry")
            role = career.get("role") if show.get("role") else None
            lines = [x for x in (place, role) if x]
        elif outcome == "진학":
            badge = "대학원"
            school = career.get("school") if show.get("company") else None
            major = career.get("major") if show.get("role") else None
            lines = [x for x in (school, major) if x]
        elif outcome == "기타":
            badge = "기타"
            lines = [career["note"]] if career.get("note") else []
    label = f"{cohort % 100:02d}학번"
    return {"cohort": label, "who": f"{label} 선배", "badge": badge, "company_shown": company_shown, "lines": lines}


# ---------- 랭킹 ----------
def week_start(now: datetime) -> datetime:
    """이번 주 월요일 0시 (한국 시간)."""
    kst = now.astimezone(KST)
    return (kst - timedelta(days=kst.weekday())).replace(hour=0, minute=0, second=0, microsecond=0)


def week_label(start: datetime) -> dict[str, int]:
    """ "11월 4주차"처럼 쓸 값. 그 주 월요일이 그 달의 몇 번째 주인지 센다."""
    return {"month": start.month, "week": (start.day - 1) // 7 + 1}


def _order(
    rows: list[dict[str, Any]], saves: list[tuple[int, datetime]], start: datetime, end: datetime
) -> tuple[list[int], Counter[int]]:
    """그 주(start ~ end)에 저장된 횟수 순. 같으면 그때까지의 전체 저장 수, 먼저 공개한 순이다."""
    week: Counter[int] = Counter(sid for sid, at in saves if start <= at < end)
    total: Counter[int] = Counter(sid for sid, at in saves if at < end)
    eligible = [r for r in rows if r["published_at"] < end]
    eligible.sort(key=lambda r: (-week[r["id"]], -total[r["id"]], r["published_at"], r["id"]))
    return [r["id"] for r in eligible], week


def ranking(rows: list[dict[str, Any]], saves: list[tuple[int, datetime]], now: datetime) -> list[dict[str, Any]]:
    """이번 주 순위와 지난주 순위에 견준 변동. rows는 이미 범위(학교 전체 등)로 거른 공개 로드맵이다."""
    start = week_start(now)
    order, week = _order(rows, saves, start, start + timedelta(days=7))
    before, _ = _order(rows, saves, start - timedelta(days=7), start)
    last = {sid: i + 1 for i, sid in enumerate(before)}
    out = []
    for i, sid in enumerate(order):
        rank = i + 1
        if sid not in last:
            change: dict[str, Any] = {"kind": "new"}
        else:
            moved = last[sid] - rank
            change = {"kind": "up" if moved > 0 else "down" if moved < 0 else "same", "by": abs(moved)}
        out.append({"id": sid, "rank": rank, "saves": week[sid], "change": change})
    return out


def in_scope(row: dict[str, Any], me: dict[str, Any], scope: str) -> bool:
    """랭킹 범위: 학교 전체, 내 학부(같은 소속), 내 조합(1트랙과 2트랙이 같음)."""
    if scope == "division":
        return bool(row["admission_unit_id"] == me["admission_unit_id"])
    if scope == "combo":
        return same_combo(row, me)
    return True


def same_combo(row: dict[str, Any], me: dict[str, Any]) -> bool:
    mine = {me["track1_id"], me["track2_id"]} - {None}
    return bool(mine) and {row["track1_id"], row["track2_id"]} - {None} == mine


# ---------- 담기 ----------
def take_term(student: Student, year: int, term: int, lane: str) -> tuple[int, int]:
    """선배 항목을 담을 내 학기.

    선배가 한 학기와 같은 학기에 넣고, 이미 지난 학기면 담을 수 있는 가장 가까운 학기로 옮긴다.

    교과는 수강 중인 학기에 담을 수 없어서 다음 학기부터다.
    """
    now = term_index(student.year, student.term)
    studying = any(c.state == "in_progress" for c in student.courses)
    earliest = now + 1 if lane == "교과" and studying else now
    index = max(term_index(year, term), earliest)
    return index // 2 + 1, index % 2 + 1


def item_at(data: dict[str, Any], year: int, term: int, index: int) -> dict[str, Any] | None:
    for t in data["terms"]:
        if (t["year"], t["term"]) == (year, term):
            return t["items"][index] if 0 <= index < len(t["items"]) else None
    return None


def clean_career(outcome: str, career: dict[str, Any]) -> dict[str, Any]:
    """고른 진로에 맞는 칸만 남긴다. 재학 중이면 아무것도 남기지 않는다."""
    keep = {"취업": ("company", "role", "industry"), "진학": ("school", "major"), "기타": ("note",)}
    return {k: (career.get(k) or "").strip() or None for k in keep.get(outcome, ())}
