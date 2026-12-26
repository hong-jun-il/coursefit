"""선배 로드맵: 학생이 공개한 로드맵을 다른 학생에게 보여 주고, 보는 학생의 로드맵과 견준다.

공개는 학생이 공개 설정에서 직접 켠다. 공개하는 내용은 학기별 항목(과목, 비교과, 자격증, 교외 활동)과
학생이 켠 진로 정보뿐이다. 이름과 학번은 넣지 않고, 성적은 "과목별 성적"을 켰을 때만 넣는다.
"""

import re
from collections import Counter
from collections.abc import Callable
from datetime import datetime, timedelta, timezone
from typing import Any
from urllib.parse import urlsplit

from app.catalog import norm
from app.models import Program, Student
from app.rules.progress import term_index

KST = timezone(timedelta(hours=9))
LANES = ("교과", "비교과", "자격증", "교외")
# 랭킹 카드의 "주요 활동"은 종류마다 하나씩 먼저 뽑는다 (시안 4b)
ACTIVITY_ORDER = ("자격증", "비교과", "교외")
ACTIVITY_SHOWN = 3
# 이번 학기 비교(시안 4a)에서 과목과 활동을 몇 개씩 보여줄지
TERM_SHOWN = 5
# 취업현황(시안 4d)에서 직무와 기업을 몇 개씩 보여줄지
JOBS_SHOWN = 4
COMPANIES_SHOWN = 8
REGULAR_TERMS = 8  # 4학년 2학기까지의 학기 수
LINKS_MAX = 3  # 공개용 링크 수
LINK_MAX = 200  # 링크 하나의 글자 수
# 후배에게 한마디 (시안 4f): 조언 한 줄과, 이미 한 과목·활동 가운데 추천할 것
WORD_MAX = 40
PICKS_MAX = 3
# 초안이 과목을 특정하지 못해 학점·포인트 자리만 잡아 둔 항목 (rules/draft.py). 공개하지도, 견주지도 않는다.
PLACEHOLDERS = {"교양필수", "선택필수교양", "일반교양", "자유선택", "비교과 프로그램"}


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
                # 학점 인정 항목(현장실습, K-MOOC 등)과 듣지 못한 과목은 공개하지 않는다
                if placeholder(it) or it.get("lane") == "학점인정" or it.get("missed"):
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
    return {"terms": terms, "tracks": [program.track1, program.track2]}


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
                if placeholder(it) or it.get("lane") == "학점인정" or it.get("missed"):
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


def takeable_count(data: dict[str, Any], have: dict[str, set[str]], takeable: Callable[[dict[str, Any]], bool]) -> int:
    """담을 거리: 내게 없고 내 로드맵에 담을 수 있는 항목의 수."""
    return sum(not has(it, have) and takeable(it) for t in data["terms"] for it in t["items"])


def compare(
    data: dict[str, Any],
    have: dict[str, set[str]],
    current: tuple[int, int],
    takeable: Callable[[dict[str, Any]], bool],
) -> dict[str, Any]:
    """상세 화면의 학기들: 항목마다 내게 있는지와 담을 수 있는지, 학기마다 없는 항목과 담을 거리의 수.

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
                "takeable": sum(it["takeable"] for it in items),
                "items": items,
            }
        )
    return {
        "terms": terms,
        "missing": sum(t["missing"] for t in terms),
        "takeable": sum(t["takeable"] for t in terms),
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
    """후배에게 보이는 머리말: 학번, 결과(취업, 대학원, 재학 중, 기타), 하는 일, 있는 곳, 링크, 한마디.

    진로는 학생이 켠 것만 넣는다. 한마디(조언 한 줄과 추천 과목·활동의 이름)는 진로와 상관없이 보인다.

    결과·기업명·직무를 숨기는 스위치는 이제 없다. 그때 숨겨 둔 학생의 것은 다시 저장할 때까지 계속 숨긴다.
    """
    result: str | None = None
    job: str | None = None
    place: str | None = None
    links: list[str] = []
    if show.get("outcome", True):
        links = career.get("links") or []
        if outcome == "재학 중":
            result, job = "재학 중", f"{year}학년 {term}학기"
        elif outcome == "취업":
            result = "취업"
            job = career.get("role") if show.get("role", True) else None
            place = career.get("company") if show.get("company", True) else None
        elif outcome == "진학":
            result = "대학원"
            job = career.get("major") if show.get("role", True) else None
            place = career.get("school") if show.get("company", True) else None
        elif outcome == "기타":
            result, job = "기타", career.get("note")
    return {
        "cohort": f"{cohort % 100:02d}학번",
        "result": result,
        "job": job,
        "place": place,
        "links": links,
        "word": career.get("word"),
        "picks": [p["name"] for p in career.get("picks") or []],
    }


# ---------- 랭킹 ----------
def ranking(rows: list[dict[str, Any]], saves: list[tuple[int, datetime]]) -> list[dict[str, Any]]:
    """저장된 횟수(누적) 순위. 같으면 먼저 공개한 순이다. rows는 이미 범위(학교 전체 등)로 거른 공개 로드맵이다."""
    total: Counter[int] = Counter(sid for sid, _ in saves)
    ordered = sorted(rows, key=lambda r: (-total[r["id"]], r["published_at"], r["id"]))
    return [{"id": r["id"], "rank": i + 1, "saves": total[r["id"]]} for i, r in enumerate(ordered)]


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


# ---------- 이번 학기 ----------
def term_window(current: int, index: int | None = None) -> list[int]:
    """견줄 학기 네 개의 순번: 지금 학기의 바로 앞 학기부터. 4학년 2학기(더 다니면 지금 학기)를 넘지 않는다.

    index는 보려는 학기다. 그 네 개에 없으면 그 학기가 들어가게 옮긴다.
    """

    def around(i: int) -> list[int]:
        last = max(REGULAR_TERMS - 1, current, i)
        start = min(max(i - 1, 0), last - 3)
        return list(range(start, start + 4))

    window = around(current)
    return window if index is None or index in window else around(index)


def this_term(
    rows: list[dict[str, Any]],
    index: int,
    have: dict[str, set[str]],
    takeable: Callable[[dict[str, Any]], bool],
) -> dict[str, Any]:
    """그 학기에 선배들이 많이 들은 과목과 많이 한 활동. rows는 이미 범위(같은 조합 등)로 거른 공개 로드맵이다.

    아직 그 학기에 이르지 않은 선배의 것은 계획일 뿐이라 세지 않는다.
    source는 담을 때 쓸 로드맵 번호와 항목 순번이다 (담을 수 있는 것을 먼저 고른다).
    """
    reached = [r for r in rows if term_index(r["year"], r["term"]) >= index]
    found: dict[tuple[str, str], dict[str, Any]] = {}
    for r in reached:
        seen = set()
        for t in r["data"]["terms"]:
            if term_index(t["year"], t["term"]) != index:
                continue
            for i, it in enumerate(t["items"]):
                key = (it["lane"], norm(it["name"]))
                mine = has(it, have)
                can = not mine and takeable(it)
                source = {"id": r["id"], "index": i}
                row = found.setdefault(
                    key,
                    {
                        "lane": it["lane"],
                        "name": it["name"],
                        "count": 0,
                        "have": mine,
                        "takeable": can,
                        "source": source,
                    },
                )
                row["have"] = row["have"] or mine
                if can and not row["takeable"]:
                    row.update(takeable=True, source=source)
                if key not in seen:
                    seen.add(key)
                    row["count"] += 1
    for row in found.values():
        row["takeable"] = row["takeable"] and not row["have"]
    ordered = sorted(found.values(), key=lambda x: (-x["count"], x["name"]))
    return {
        "reached": len(reached),
        "courses": [x for x in ordered if x["lane"] == "교과"][:TERM_SHOWN],
        "activities": [x for x in ordered if x["lane"] != "교과"][:TERM_SHOWN],
    }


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


def clean_link(text: str) -> str | None:
    """공개용 링크 하나를 다듬는다. http(s)로 여는 바깥 주소가 아니면 None. 후배 화면에서 그대로 열리는 값이다."""
    text = text.strip()
    if not text or len(text) > LINK_MAX or re.search(r"[\s<>\"'\\]", text):
        return None
    url = text if "://" in text else f"https://{text}"
    try:
        parts = urlsplit(url)
        host = parts.hostname or ""
    except ValueError:
        return None
    if (
        parts.scheme not in ("http", "https")
        or parts.username
        or not re.fullmatch(r"[\w-]+(\.[\w-]+)*\.[^\W\d_]{2,}", host)
    ):
        return None
    return url


def clean_career(outcome: str, career: dict[str, Any], candidates: list[dict[str, Any]]) -> dict[str, Any]:
    """고른 진로에 맞는 칸, 링크, 한마디만 남긴다 (시안 4f).

    추천은 candidates(pick_candidates)에 있는 것만 남긴다. 화면이 보낸 학기는 믿지 않고 candidates의 것을 쓴다.
    """
    keep = {"취업": ("company", "role"), "진학": ("school", "major"), "기타": ("note",)}
    out: dict[str, Any] = {k: (career.get(k) or "").strip() or None for k in keep.get(outcome, ())}
    links = (clean_link(x) for x in career.get("links") or [])
    out["links"] = list(dict.fromkeys(x for x in links if x))
    out["word"] = " ".join((career.get("word") or "").split())[:WORD_MAX] or None
    allowed = {(c["lane"], c["name"]): c for c in candidates}
    picks = [allowed[key] for p in career.get("picks") or [] if (key := (p.get("lane"), p.get("name"))) in allowed]
    out["picks"] = list({(p["lane"], p["name"]): p for p in picks}.values())[:PICKS_MAX]
    return out


def missing_field(outcome: str, career: dict[str, Any]) -> str | None:
    """공개할 때 꼭 적어야 하는데 비어 있는 칸의 이름 (시안 4f-6). 조언 한 줄은 어떤 진로든 적는다."""
    need = {"취업": ("role", "직무"), "진학": ("major", "전공")}.get(outcome)
    if need and not career.get(need[0]):
        return need[1]
    return None if career.get("word") else "조언 한 줄"


def pick_candidates(data: dict[str, Any], year: int, term: int) -> list[dict[str, Any]]:
    """추천으로 고를 수 있는 과목·활동: 지금 학기까지 한 것, 최근 학기부터 (시안 4f-7). data는 snapshot의 결과다."""
    now = term_index(year, term)
    out: dict[tuple[str, str], dict[str, Any]] = {}
    for t in sorted(data["terms"], key=lambda t: -term_index(t["year"], t["term"])):
        if term_index(t["year"], t["term"]) > now:
            continue
        for it in t["items"]:
            out.setdefault(
                (it["lane"], it["name"]), {"year": t["year"], "term": t["term"], **{k: it[k] for k in ("lane", "name")}}
            )
    return list(out.values())


def editable_settings(settings: dict[str, Any] | None) -> tuple[str, dict[str, Any]]:
    """공개 설정 화면에 채워 넣을 진로와 그 내용.

    전에 있던 스위치로 숨겨 둔 것은 비워서 보여준다. 채운 채로 두면 다시 저장할 때 저절로 공개된다.
    """
    if not settings:
        return "재학 중", {}
    show, career = settings["show"], dict(settings["career"])
    if not show.get("outcome", True):
        return "재학 중", {}
    hidden = [
        k
        for key, names in (("company", ("company", "school")), ("role", ("role", "major")))
        for k in names
        if not show.get(key, True)
    ]
    return settings["outcome"], {k: v for k, v in career.items() if k not in hidden}


# ---------- 취업현황 ----------
def careers(rows: list[dict[str, Any]]) -> dict[str, Any]:
    """4d 취업현황: 졸업 후 진로를 알려 준 선배들의 결과, 직무, 기업. rows는 이미 범위로 거른 공개 로드맵이다."""
    cards = [card(r["cohort"], r["outcome"], r["career"], r["show"], r["year"], r["term"]) for r in rows]
    answered = [c for c in cards if c["result"] in ("취업", "대학원", "기타")]
    count = Counter(c["result"] for c in answered)
    hired = [c for c in answered if c["result"] == "취업"]
    jobs = Counter(c["job"].strip() for c in hired if c["job"])
    places = Counter(c["place"].strip() for c in hired if c["place"])
    top = jobs.most_common(JOBS_SHOWN)
    rest = sum(jobs.values()) - sum(n for _, n in top)
    named = [*top, ("그 밖의 직무", rest)] if rest else top
    total = len(answered)
    return {
        "answered": total,
        "results": [
            {"label": label, "percent": round(100 * count[key] / total) if total else 0}
            for label, key in (("취업", "취업"), ("진학", "대학원"), ("기타", "기타"))
        ],
        "jobs": [{"label": name, "percent": round(100 * n / sum(jobs.values()))} for name, n in named],
        "companies": [{"name": name, "count": n} for name, n in places.most_common(COMPANIES_SHOWN)],
        "company_shown": sum(places.values()),
        "company_hidden": len(hired) - sum(places.values()),
    }
