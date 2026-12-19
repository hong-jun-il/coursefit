"""로드맵의 학기에 항목을 담는다.

교과는 편성표에 있는 과목만 담는다. 비교과·자격증·교외 활동은 이름으로 담고, 졸업요건 계산에는 넣지 않는다.
이번 학기에 열리는 과목은 편성표의 학기로 본다. 실제 개설 학기와 다를 수 있다.
"""

import copy
from typing import Any

from app.catalog import Catalog, ipp_only, norm
from app.models import PastActivity, Student
from app.rules.credit_cap import term_cap
from app.rules.progress import term_index
from app.rules.settle import closed_before, statuses

LANES = ("교과", "비교과", "자격증", "교외")
ACTIVITIES = ("인턴십", "동아리", "공모전", "대외활동", "어학", "기타")
CATEGORY = {"basic": "전공기초", "required": "전공필수", "elective": "전공선택"}
SHORT = {"basic": "전기", "required": "전필", "elective": "전선"}
OFFERED_LIMIT = 15
REGULAR_YEARS = 4  # 정규 학기는 4학년 2학기까지다
MAX_YEAR = 8  # 학기를 추가할 수 있는 마지막 학년
SEARCH_LIMIT = 20


def term_state(student: Student, year: int, term: int) -> str:
    """그 학기가 지난 학기(done)인지, 수강 중(current)인지, 앞으로의 학기(planned)인지."""
    now, index = term_index(student.year, student.term), term_index(year, term)
    if index < now:
        return "done"
    studying = any(c.state == "in_progress" for c in student.courses)
    return "current" if index == now and studying else "planned"


def _keys(code: str | None, name: str) -> set[str]:
    return {k for k in (code, norm(name)) if k}


def _taken(student: Student) -> set[str]:
    return {k for c in student.courses for k in _keys(c.code, c.name)}


def _planned_courses(student: Student, plan: dict[str, Any]) -> dict[str, tuple[int, int, int]]:
    """앞으로 들을 계획에 담긴 과목 → (학년, 학기, 그 학기 안의 순번).

    지난 학기에 못 들은 과목은 다시 담을 수 있으므로 뺀다.
    """
    out: dict[str, tuple[int, int, int]] = {}
    settled = statuses(student, plan)
    for t in plan.get("terms", []):
        for index, item in enumerate(t["items"]):
            if item["lane"] == "교과" and item.get("name") and (t["year"], t["term"], index) not in settled:
                for key in _keys(item.get("code"), item["name"]):
                    out.setdefault(key, (t["year"], t["term"], index))
    return out


def missed_courses(student: Student, plan: dict[str, Any]) -> dict[str, dict[str, int]]:
    """지난 학기에 담았지만 듣지 못한 과목 → 담았던 학기. 여러 번이면 마지막 학기다."""
    settled = statuses(student, plan)
    return {
        key: {"year": t["year"], "term": t["term"]}
        for t in plan.get("terms", [])
        for index, item in enumerate(t["items"])
        if settled.get((t["year"], t["term"], index)) == "missed"
        for key in _keys(item.get("code"), item["name"])
    }


def retry_options(
    student: Student, plan: dict[str, Any], catalog: Catalog, result: dict[str, Any], code: str | None, name: str
) -> dict[str, Any]:
    """못 들은 과목을 다시 담을 수 있는 학기: 그 과목이 열리는 학기 가운데 앞으로의 학기.

    정규 학기가 모자랄 수 있으므로, 그 과목이 열리는 추가 학기 하나(new)를 함께 준다. 편성표에 없으면 ValueError.
    """
    keys = _keys(code, name)
    mine = [tr["unit_id"] for tr, _ in _tracks(result)]
    found = _find_course(catalog, mine, code, name) or catalog.find_course(name, mine)
    if not found:
        raise ValueError("그 과목을 편성표에서 찾지 못했어요.")
    unit_id, course = found
    rows = [r for r in catalog.curriculum.get(unit_id, []) if _keys(r["code"], r["name"]) & keys]
    semesters = {r["semester"] for r in rows if r["semester"]} or {1, 2}
    credits = {(t["year"], t["term"]): t["credits"] for t in plan.get("terms", [])}
    last = max([REGULAR_YEARS * 2 - 1, *(term_index(y, t) for y, t in credits)])
    terms: list[dict[str, Any]] = []
    for index in range(closed_before(student), MAX_YEAR * 2):
        year, term = index // 2 + 1, index % 2 + 1
        if calendar_of(student, year, term)[1] not in semesters:
            continue
        used, cap = credits.get((year, term), 0.0), term_cap(student, catalog, index)
        room = used + course["credits"] <= cap
        terms.append(
            {"year": year, "term": term, "credits": used, "max_credits": cap, "room": room, "new": index > last}
        )
        if index > last:
            break
    return {
        "code": course["code"],
        "name": course["name"],
        "unit_id": unit_id,
        "semester": next(iter(semesters)) if len(semesters) == 1 else None,
        "terms": terms,
    }


def _tag(where: str, category: str) -> str:
    """담기 목록의 꼬리표: "2트랙 · 전기", 다른 단위면 "웹공학트랙 · 전선", 트랙이 하나면 "전기"."""
    return f"{where.strip()} · {SHORT[category]}" if where.strip() else SHORT[category]


def calendar_of(student: Student, year: int, term: int) -> tuple[int, int]:
    """그 학년·학기의 달력 연도와 학기. 학생의 지금 학기에서 떨어진 만큼 옮긴다."""
    steps = term_index(year, term) - term_index(student.year, student.term)
    index = student.calendar_year * 2 + (student.calendar_term - 1) + steps
    return index // 2, index % 2 + 1


def _tracks(result: dict[str, Any]) -> list[tuple[dict[str, Any], str]]:
    """학생의 트랙과, 이름 앞에 붙일 말 ("1트랙 " 등. 트랙이 하나면 붙이지 않는다)."""
    tracks = result["tracks"]
    return [(tr, f"{tr['slot']}트랙 " if len(tracks) > 1 else "") for tr in tracks]


def course_options(
    student: Student, plan: dict[str, Any], catalog: Catalog, result: dict[str, Any], year: int, term: int, query: str
) -> dict[str, Any]:
    """교과 탭: 졸업요건에 부족한 과목, 이 학기에 열리는 과목, 검색 결과."""
    taken, planned = _taken(student), _planned_courses(student, plan)
    missed = missed_courses(student, plan)
    semester = calendar_of(student, year, term)[1]

    def row(r: dict[str, Any], tag: str, unit_id: str) -> dict[str, Any]:
        keys = _keys(r["code"], r["name"])
        out: dict[str, Any] = {
            "code": r["code"],
            "name": r["name"],
            "credits": r["credits"],
            "tag": tag,
            "major": SHORT.get(r["category"]),  # 전기·전필·전선. 꼬리표 끝의 이 글자에 색을 입힌다
            "unit_id": unit_id,
            "state": "open",
        }
        hit = next((planned[k] for k in keys if k in planned), None)
        last = next((missed[k] for k in keys if k in missed), None)
        if last:
            out["missed_term"] = last
        if keys & taken:
            out["state"] = "taken"
        elif hit and hit[:2] == (year, term):
            out.update(state="added", plan_index=hit[2])
        elif hit:
            out.update(state="elsewhere", planned_term={"year": hit[0], "term": hit[1]})
        return out

    # 졸업요건에 부족한 과목 가운데 이 학기(1학기·2학기)에 편성된 것만 보인다.
    # 다른 학기에만 열리는 과목은 이 학기에 들을 수 없다.
    # 남은 학점에서는 계획에 담은 과목도 뺀다. 다 담아 0이 된 종류(전공기초·전공필수)는 이 묶음에서 빠진다.
    lacking: list[dict[str, Any]] = []
    short: dict[str, float] = {}
    shown: set[str] = set()
    counted: set[str] = set()
    for tr, prefix in _tracks(result):
        for category in ("basic", "required"):
            need = tr[category]["short"]
            for r in catalog.unit_courses(tr["unit_id"]):
                keys = _keys(r["code"], r["name"])
                if r["category"] == category and keys & planned.keys() and not keys & taken and not keys & counted:
                    counted |= keys
                    need -= r["credits"] or 0
            if need <= 0:
                continue
            short[category] = short.get(category, 0) + need
            for r in catalog.curriculum.get(tr["unit_id"], []):
                if ipp_only(r):
                    continue  # IPP에 참여하지 않으면 전공필수가 아니다. 이 학기에 열리는 과목에서 고를 수 있다
                keys = _keys(r["code"], r["name"])
                if r["category"] == category and r["semester"] == semester and not keys & taken and not keys & shown:
                    shown |= keys
                    lacking.append(row(r, _tag(prefix, category), tr["unit_id"]))

    # 이 학기에 열리는 과목: 편성표에서 이 학년·이 학기에 놓인 과목만 보인다.
    # 정규 학기를 넘겨 추가한 학기(5학년~)는 4학년 편성을 본다.
    grade = min(year, REGULAR_YEARS)
    offered: list[dict[str, Any]] = []
    for tr, prefix in _tracks(result):
        for r in catalog.curriculum.get(tr["unit_id"], []):
            keys = _keys(r["code"], r["name"])
            # 지난 학기에 못 들은 과목은 낮은 학년의 것이라도 이 학기에 열리면 함께 보인다
            if (r["year"] == grade or keys & missed.keys()) and r["semester"] == semester and not keys & shown:
                shown |= keys
                offered.append(row(r, _tag(prefix, r["category"]), tr["unit_id"]))
    # 담을 수 있는 과목을 먼저 보여준다
    offered.sort(key=lambda o: (o["state"] == "taken", "missed_term" not in o, o["name"]))

    results = None
    if query.strip():
        mine = {tr["unit_id"]: prefix for tr, prefix in _tracks(result)}
        results = []
        for unit_id, r in catalog.search_courses(query, prefer=list(mine), limit=SEARCH_LIMIT):
            where = mine[unit_id] if unit_id in mine else f"{catalog.unit_name(unit_id)} "
            results.append(row(r, _tag(where, r["category"]), unit_id))

    labels = [f"{CATEGORY[c]} {int(v) if float(v).is_integer() else v}학점" for c, v in short.items()]
    return {
        "lacking": {"label": " · ".join(labels) + " 남음", "items": lacking} if lacking else None,
        "offered": offered[:OFFERED_LIMIT],
        "results": results,
    }


def _named(plan: dict[str, Any], lane: str) -> set[str]:
    return {norm(i["name"]) for t in plan.get("terms", []) for i in t["items"] if i["lane"] == lane}


def _noted(past: list[PastActivity], lane: str) -> set[str]:
    """지난 학기에 했다고 적은 활동의 이름."""
    return {norm(p.name) for p in past if p.lane == lane}


def certificate_options(plan: dict[str, Any], catalog: Catalog, query: str, past: list[PastActivity]) -> dict[str, Any]:
    """자격증 탭: 목록에서 찾은 자격증. 검색어가 없으면 아무것도 보여주지 않는다."""
    added = _named(plan, "자격증") | _noted(past, "자격증")
    found = catalog.search_certificates(query, SEARCH_LIMIT) if query.strip() else []
    return {
        "results": [
            {"name": c["name"], "label": c["label"], "state": "added" if norm(c["name"]) in added else "open"}
            for c in found
        ]
    }


def program_options(
    programs: list[dict[str, Any]], plan: dict[str, Any], saved: set[int], query: str
) -> dict[str, Any]:
    """비교과 탭: 수집해 둔 프로그램을 이름으로 찾는다."""
    q = norm(query).lower()
    added = _named(plan, "비교과")
    found = [p for p in programs if q and q in norm(p["title"]).lower()]
    found.sort(key=lambda p: p["id"], reverse=True)  # 최근에 올라온 것부터
    return {
        "results": [
            {
                "program_id": p["id"],
                "name": p["title"],
                "label": p.get("institution"),
                "state": "added" if p["id"] in saved or norm(p["title"]) in added else "open",
            }
            for p in found[:SEARCH_LIMIT]
        ]
    }


def plan_term(plan: dict[str, Any], student: Student, year: int, term: int) -> dict[str, Any]:
    """계획에서 그 학기를 찾는다. 없으면 만들어 순서에 맞게 끼운다 (수강 중인 학기는 초안에 없다)."""
    for t in plan["terms"]:
        if (t["year"], t["term"]) == (year, term):
            return t
    calendar_year, calendar_term = calendar_of(student, year, term)
    new = {
        "year": year,
        "term": term,
        "calendar_year": calendar_year,
        "calendar_term": calendar_term,
        "extra": year > 4,
        "credits": 0.0,
        "points": 0,
        "items": [],
    }
    plan["terms"].append(new)
    plan["terms"].sort(key=lambda t: term_index(t["year"], t["term"]))
    return new


def add_term(student: Student, plan: dict[str, Any], index: int) -> dict[str, Any]:
    """계획 끝에 빈 학기 하나를 더한 새 계획을 돌려준다. index는 더할 학기의 순번(1학년 1학기가 0)이다."""
    year, term = index // 2 + 1, index % 2 + 1
    if year > MAX_YEAR:
        raise ValueError("학기를 더 추가할 수 없어요.")
    plan = copy.deepcopy(plan)
    if any((t["year"], t["term"]) == (year, term) for t in plan["terms"]):
        raise ValueError("이미 있는 학기예요.")
    plan_term(plan, student, year, term)
    return plan


def remove_term(plan: dict[str, Any], year: int, term: int) -> dict[str, Any]:
    """추가한 학기(4학년 2학기 뒤)를 담은 것과 함께 지운 새 계획을 돌려준다.

    학기는 이어서 다니므로 사이가 비지 않게, 지운 학기 뒤의 학기를 한 학기씩 당긴다. 담은 것도 함께 옮겨 간다.
    """
    if year <= REGULAR_YEARS:
        raise ValueError("추가한 학기만 지울 수 있어요.")
    removed = term_index(year, term)
    if not any(term_index(t["year"], t["term"]) == removed for t in plan["terms"]):
        raise ValueError("그 학기를 찾지 못했어요. 화면을 새로 고쳐 주세요.")
    terms = []
    for t in copy.deepcopy(plan["terms"]):
        index = term_index(t["year"], t["term"])
        if index == removed:
            continue
        if index > removed:
            calendar = t["calendar_year"] * 2 + t["calendar_term"] - 2  # 한 학기 앞의 달력 학기
            t.update(
                year=(index - 1) // 2 + 1,
                term=(index - 1) % 2 + 1,
                calendar_year=calendar // 2,
                calendar_term=calendar % 2 + 1,
            )
            t["extra"] = t["year"] > REGULAR_YEARS
        terms.append(t)
    return {**plan, "terms": terms}


def _find_course(catalog: Catalog, units: list[str], code: str | None, name: str) -> tuple[str, dict[str, Any]] | None:
    for unit_id in units:
        hit = catalog.lookup(unit_id, code, name)
        if hit:
            return unit_id, hit
    return None


def add_item(
    student: Student,
    plan: dict[str, Any],
    catalog: Catalog,
    result: dict[str, Any],
    year: int,
    term: int,
    lane: str,
    name: str,
    code: str | None = None,
    unit_id: str | None = None,
    activity: str | None = None,
) -> dict[str, Any]:
    """학기에 항목 하나를 담은 새 계획을 돌려준다. 담을 수 없으면 ValueError."""
    state = term_state(student, year, term)
    if state == "done":
        raise ValueError("지난 학기에는 담을 수 없어요.")
    if lane not in LANES:
        raise ValueError("담을 수 없는 종류예요.")
    name = name.strip()
    if not name:
        raise ValueError("이름을 적어 주세요.")
    plan = copy.deepcopy(plan)

    if lane == "교과":
        if state == "current":
            raise ValueError("수강 중인 학기에는 과목을 담을 수 없어요.")
        mine = {tr["unit_id"]: prefix for tr, prefix in _tracks(result)}
        units = [*mine, *([unit_id] if unit_id and unit_id not in mine else [])]
        found = _find_course(catalog, units, code, name)
        if not found:
            raise ValueError("그 과목을 편성표에서 찾지 못했어요.")
        owner, course = found
        keys = _keys(course["code"], course["name"])
        if keys & _taken(student):
            raise ValueError("이미 들은 과목이에요.")
        if keys & set(_planned_courses(student, plan)):
            raise ValueError("이미 담은 과목이에요.")
        # 5학년 2학기에 담으면 5학년 1학기도 함께 생긴다 (학기는 이어서 다닌다)
        for index in range(REGULAR_YEARS * 2, term_index(year, term)):
            plan_term(plan, student, index // 2 + 1, index % 2 + 1)
        target = plan_term(plan, student, year, term)
        cap = term_cap(student, catalog, term_index(year, term))
        if target["credits"] + course["credits"] > cap:
            raise ValueError(f"한 학기에 {cap}학점까지 담을 수 있어요.")
        category = CATEGORY[course["category"]]
        reason = mine[owner] + category if owner in mine else f"졸업학점 채우기 · {catalog.unit_name(owner)} {category}"
        target["items"].append(
            {
                "lane": "교과",
                "code": course["code"],
                "name": course["name"],
                "credits": course["credits"],
                "reason": reason,
                "offered": f"{course['year']}학년 {course['semester']}학기 편성" if course["year"] else None,
                "added": True,
            }
        )
        target["credits"] += course["credits"]
        return plan

    if lane == "교외" and activity not in ACTIVITIES:
        raise ValueError("어떤 활동인지 골라 주세요.")
    if lane == "자격증" and norm(name) in _noted(student.past_activities, lane):
        raise ValueError("이미 딴 자격증이에요.")
    target = plan_term(plan, student, year, term)
    # 자격증은 한 번만 따면 되므로 어느 학기에 담았든 다시 담지 않는다
    scope = plan["terms"] if lane == "자격증" else [target]
    if any(i["lane"] == lane and norm(i["name"]) == norm(name) for t in scope for i in t["items"]):
        raise ValueError("이미 담았어요.")
    item: dict[str, Any] = {"lane": lane, "name": name, "added": True}
    if lane == "교외":
        item["activity"] = activity
    target["items"].append(item)
    return plan
