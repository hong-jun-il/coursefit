"""로드맵 초안. 부족한 요건을 남은 학기에 채워 넣는다.

과목은 편성표의 학기(1학기·2학기)에 맞춰 놓는다. 편성 학기가 실제 개설 학기와 같다고 가정한 것이다.
관리자가 학생의 학번에 추천 과목을 놓아 둔 트랙은, 그 과목을 먼저 골라 관리자가 놓은 학년·학기에 둔다.
"""

from math import ceil
from typing import Any

from app.catalog import Catalog, ipp_only, norm
from app.models import Program, Student
from app.rules.graduation import check
from app.rules.liberal_basic import SEAT, same
from app.rules.plan_requirements import with_plan

REGULAR_YEARS = 4  # 정규 학기는 4학년 2학기까지다
# 편성표의 구분을 이수구분으로. 계획 항목의 category는 들은 과목과 같은 이수구분을 쓴다
MAJOR = {"basic": "전기", "required": "전필", "elective": "전선"}
MAJOR_NAME = {"basic": "전공기초", "required": "전공필수", "elective": "전공선택"}


def _next(year: int, term: int, cy: int, ct: int) -> tuple[int, int, int, int]:
    """다음 학기. 휴학 등으로 학년 학기와 달력 학기가 어긋날 수 있어 따로 센다."""
    year, term = (year, 2) if term == 1 else (year + 1, 1)
    cy, ct = (cy, 2) if ct == 1 else (cy + 1, 1)
    return year, term, cy, ct


def _terms(student: Student) -> list[dict[str, Any]]:
    """초안을 채울 학기: 4학년 2학기까지. 그 뒤의 학기는 학생이 로드맵에서 직접 추가한다.

    이미 4학년을 넘긴 학생은 곧 시작할 학기 하나만 넣는다.
    """
    cur = (student.year, student.term, student.calendar_year, student.calendar_term)
    studying = any(c.state == "in_progress" for c in student.courses)
    if studying:
        cur = _next(*cur)  # 이번 학기는 이미 듣고 있으므로 다음 학기부터 채운다
    out: list[dict[str, Any]] = []
    while cur[0] <= REGULAR_YEARS or (not out and not studying):
        year, term, cy, ct = cur
        out.append(
            {
                "year": year,
                "term": term,
                "calendar_year": cy,
                "calendar_term": ct,
                "extra": year > 4,
                "credits": 0.0,
                "points": 0,
                "items": [],
            }
        )
        cur = _next(*cur)
    return out


def _advice_order(advice: dict[str, Any] | None) -> tuple[int, int]:
    """꼭 들어야 하는 것, 추천하는 것, 그 밖의 과목 순서. 같은 묶음에서는 관리자가 놓은 순서(학기, 그 안의 위아래)다."""
    if advice is None:
        return 2, 0
    return (0 if advice["must"] else 1), advice["rank"]


def plan(student: Student, catalog: Catalog, program: Program | None = None) -> dict[str, Any]:
    program = program or student.program
    result = check(student, catalog, program)
    common = catalog.rules_for(student.cohort)["common"]
    cap = common["max_credits_per_term"]
    terms = _terms(student)
    first_year = terms[0]["year"] if terms else student.year
    unplaced = 0.0  # 채울 학기에 자리가 없어 넣지 못한 학점
    beyond: list[tuple[dict[str, Any], int, int]] = []  # 학점을 채운 뒤에도 꼭 들어야 하는 과목 (과목, 학기, 학년)
    taken = {c.code or norm(c.name) for c in student.courses}
    chosen: set[str] = set()
    basics: list[dict[str, Any]] = []  # 넣은 전공기초
    shares_basic = catalog.rules_for(student.cohort)["options"]["shared_basic_counts_for_both_tracks"]
    warnings: list[str] = []

    def place(item: dict[str, Any], semester: int | None, min_year: int = 0, needed: bool = True) -> None:
        nonlocal unplaced
        for strict in (True, False):
            for t in terms:
                if semester and t["calendar_term"] != semester:
                    continue
                if strict and t["year"] < min_year:
                    continue
                if t["credits"] + item["credits"] <= cap:
                    t["items"].append(item)
                    t["credits"] += item["credits"]
                    return
        if needed:
            unplaced += item["credits"]

    # 1) 전공: 트랙마다 기초 → 필수 → 선택 순으로 부족분을 채운다.
    for tr in result["tracks"]:
        unit_id = tr["unit_id"]
        advised = catalog.plan_for(unit_id, student.cohort)
        pool = [
            {**r, "advice": advised.get(key)}
            for r in catalog.unit_courses(unit_id)
            if (key := r["code"] or norm(r["name"])) not in taken and (key in advised or not ipp_only(r))
        ]
        # 이미 지난 학년의 전공선택은 뒤로 미룬다 (2학년에게 1학년 과목을 먼저 권하지 않는다).
        # 관리자가 놓은 과목은 그보다 먼저 고른다
        pool.sort(
            key=lambda r: (
                _advice_order(r["advice"]),
                r["category"] == "elective" and (r["year"] or 0) < first_year,
            )
        )
        need = {"basic": tr["basic"]["short"], "required": tr["required"]["short"]}
        need["elective"] = max(0, tr["subtotal"]["short"] - need["basic"] - need["required"])
        for cat in ("basic", "required", "elective"):
            for r in pool:
                key = r["code"] or norm(r["name"])
                advice = r["advice"]
                if r["category"] != cat or key in chosen:
                    continue
                full = need[cat] <= 0
                if full and not (advice and advice["must"]):  # 꼭 들어야 하는 과목은 학점이 차도 넣는다
                    continue
                chosen.add(key)
                item = {
                    "lane": "교과",
                    "code": r["code"],
                    "name": r["name"],
                    "credits": r["credits"],
                    "category": MAJOR[cat],
                    "slot": tr["slot"],
                }
                if cat == "basic":
                    basics.append(r)
                if advice and full and need["elective"] <= 0:
                    beyond.append((item, advice["term"], advice["year"]))
                    continue
                # 기준보다 더 넣은 기초·필수 학점만큼 전공선택을 덜 넣는다
                need["elective" if full else cat] -= r["credits"]
                place(
                    item,
                    advice["term"] if advice else r["semester"],
                    advice["year"] if advice else r["year"] or 0,
                )
            if cat == "basic" and need[cat] > 0 and shares_basic:
                hits = (catalog.lookup(unit_id, b["code"], b["name"]) for b in basics)
                if any(hit and hit["category"] == "basic" for hit in hits):
                    # 1트랙에 넣은 전공기초가 이 트랙의 전공기초이기도 하다. 남는 학점은 전공선택으로 채운다
                    need["elective"] += need[cat]
                    continue
            if need[cat] > 0:
                warnings.append(
                    f"{tr['name']}의 {MAJOR_NAME[cat]} {int(need[cat])}학점을 채울 과목을 편성표에서 찾지 못했어요."
                )

    def place_assigned(item: dict[str, Any], course: dict[str, Any]) -> bool:
        """학교가 배정하는 과목을 1학년 학기에 넣는다. 1·2학기 중 어느 쪽인지는 반에 달려 있어 덜 찬 학기에 둔다."""
        first = [t for t in terms if t["year"] == 1 and t["credits"] + item["credits"] <= cap]
        if not first:
            return False
        term = min(first, key=lambda t: t["credits"])
        term["items"].append({**item, "assigned": True})
        term["credits"] += item["credits"]
        return True

    # 2) 전공 학점을 채운 뒤에도 꼭 들어야 하는 과목은 자유선택 대신 넣는다.
    # 졸업에 필요한 것이 들어갈 자리는 남겨 두고, 이미 지난 학기의 과목은 자유선택이 남아 있을 때만 넣는다.
    lib = result["liberal"]
    # 아직 안 들은 분야부터 채우고, 남는 학점은 분야와 상관없이 채운다
    new_area = max(0, lib["areas"]["required"] - lib["areas"]["earned"]) * 3 if lib else 0
    selective = max(lib["selective"]["short"], new_area) if lib else 0
    named = selective + (lib["basic"]["short"] if lib else 0)
    # 교양필수와 선택필수교양을 채우고도 모자란 교양 학점. 어떤 교양이든 된다
    free_liberal = max(0, lib["total"]["short"] - named) if lib else 0
    liberal = named + free_liberal
    for item, semester, year in beyond:
        free = result["total"]["short"] - sum(t["credits"] for t in terms) - unplaced - liberal
        passed = bool(terms) and (year, semester) < (terms[0]["year"], terms[0]["term"])
        seats = sum(int(cap - t["credits"]) // 3 for t in terms)
        still = ceil((liberal + max(0, free - item["credits"])) / 3)
        if seats > still and (free > 0 or not passed):
            place(item, semester, year, needed=False)

    # 3) 교양과 자유선택: 과목을 특정할 수 없어 학점 자리만 잡아 둔다.
    # new_area: 아직 안 들은 선필교 분야를 채울 자리 (rules/plan_requirements.py가 분야 수에 더한다)
    def placeholders(credits: float, name: str, category: str, new_area: bool = False) -> None:
        while credits > 0:
            chunk = min(3, credits)
            item = {"lane": "교과", "code": None, "name": name, "credits": chunk, "category": category}
            place({**item, "new_area": True} if new_area else item, None)
            credits -= chunk

    if lib:
        rule = catalog.liberal_rule(student.cohort) or {}
        undeclared = catalog.admission_units[student.admission_unit_id]["kind"] == "undeclared"
        left = lib["basic"]["short"]
        # 교양필수 과목이 정해진 학번(17·18학번, 24학번 이후)은 안 들은 과목을, 자리가 정해진 학번(19~23학번)은
        # 빈자리의 과목을 이름으로 넣는다.
        # 그해 신입생의 교양필수는 학교가 반을 배정해 일괄 수강신청한다. 이전 학번인 1학년은 해당하지 않는다.
        bulk = bool(rule.get("bulk_enroll")) and student.year == 1 and student.cohort == student.calendar_year
        empty = [slot for slot in rule.get("basic_slots", []) if slot["name"] in lib["basic"]["missing"]]
        for course in [*empty, *rule.get("basic_courses", [])]:
            name = (undeclared and course.get("undeclared_alt")) or course["name"]
            if left <= 0 or any(same(c.name, n) for c in student.courses for n in (name, course["name"])):
                continue
            item = {"lane": "교과", "code": None, "name": name, "credits": course["credits"], "category": "교필"}
            # 대체 과목(상상력인재학부)은 일괄 신청 여부를 확인하지 못해 고정하지 않는다.
            if not (bulk and course.get("bulk") and name == course["name"] and place_assigned(item, course)):
                place(item, None)
            left -= course["credits"]
        placeholders(max(0, left), SEAT, "교필")
        placeholders(new_area, "선택필수교양", "선필교", new_area=True)
        placeholders(selective - new_area, "선택필수교양", "선필교")
        placeholders(free_liberal, "일반교양", "일교")
    planned = sum(t["credits"] for t in terms) + unplaced
    placeholders(max(0, result["total"]["short"] - planned), "자유선택", "일선")

    # 4) 비교과: 학기당 200포인트까지만 인정된다.
    points_cap = common["points_per_term_cap"]
    left = result["points"]["short"]
    for t in terms:
        if left <= 0:
            break
        got = min(points_cap, left)
        t["items"].append(
            {
                "lane": "비교과",
                "code": None,
                "name": "비교과 프로그램",
                "credits": 0,
                "points": got,
            }
        )
        t["points"] = got
        left -= got

    used = [i for i, t in enumerate(terms) if t["items"]]
    shown = terms[: max(used, default=0) + 1]
    # 마지막으로 다니는 학기: 초안의 마지막 학기, 채울 학기가 없으면 지금 다니는 학기
    last_year, last_term = (
        (shown[-1]["calendar_year"], shown[-1]["calendar_term"])
        if shown
        else (student.calendar_year, student.calendar_term)
    )
    month = 8 if last_term == 1 else 2
    grad_year = last_year if last_term == 1 else last_year + 1
    after = with_plan(student.model_copy(update={"program": program}), {"terms": terms}, catalog)
    return {
        "program": {
            "type": program.type,
            "track1": catalog.unit_name(program.track1),
            "track2": catalog.unit_name(program.track2),
        },
        "terms": [{**t, "label": f"{t['year']}학년 {t['term']}학기" if not t["extra"] else "초과학기"} for t in shown],
        # delayed: 이 초안대로는 그때 졸업할 수 없다 (넣지 못한 학점이 있거나 이미 초과학기다)
        # met: 이 초안대로 들으면 학점 요건이 모두 찬다. 편성표에 과목이 모자라면 자리가 있어도 차지 않는다
        "graduation": {
            "year": grad_year,
            "month": month,
            "delayed": unplaced > 0 or bool(shown and shown[-1]["extra"]),
            "unplaced_credits": unplaced,
            "met": after["remaining_credits"] <= 0,
        },
        "remaining_credits": result["remaining_credits"],
        "warnings": warnings,
    }


def outline(track1: str, track2: str | None, catalog: Catalog) -> list[dict[str, Any]]:
    """탐색 로드맵: 두 트랙의 전공기초·전공필수를 학년별로 보여준다."""
    years: dict[int, list[dict]] = {}
    seen: set[str] = set()
    for slot, unit_id in ((1, track1), (2, track2)):
        if not unit_id:
            continue
        for r in catalog.unit_courses(unit_id):
            key = r["code"] or norm(r["name"])
            if r["category"] == "elective" or key in seen or ipp_only(r):
                continue
            seen.add(key)
            years.setdefault(r["year"] or 1, []).append(
                {
                    "slot": slot,
                    "name": r["name"],
                    "semester": r["semester"],
                    "category": "전공기초" if r["category"] == "basic" else "전공필수",
                }
            )
    return [{"year": y, "items": items} for y, items in sorted(years.items())]


def yearly(result: dict[str, Any]) -> list[dict[str, Any]]:
    """초안을 학년별로 줄여 보여준다 (시안 1c-4). 학기마다 전공기초·전공필수를 먼저, 그다음 전공선택을 둔다.

    majors는 courses와 같은 순서의 이수 구분(전기·전필·전선)이다. 배포 중에 열려 있던 화면이 courses를 이름으로
    그리므로, 이름은 그대로 두고 구분을 따로 보낸다.
    """
    years: dict[int, dict[str, Any]] = {}
    for term in result["terms"]:
        y = years.setdefault(term["year"], {"year": term["year"], "terms": []})
        majors = [i for i in term["items"] if i.get("category") in ("전기", "전필", "전선")]
        majors.sort(key=lambda i: i["category"] == "전선")
        if majors:
            y["terms"].append(
                {
                    "term": term["term"],
                    "courses": [i["name"] for i in majors],
                    "majors": [i["category"] for i in majors],
                }
            )
    ordered = [years[k] for k in sorted(years)]
    out = []
    for i, y in enumerate(ordered):
        last = i == len(ordered) - 1
        tag = "졸업 요건" if last and len(ordered) > 1 else ("트랙 기초" if i == 0 else "트랙 심화")
        note = {
            "트랙 기초": "1·2트랙 신청은 1학년 2학기 11월에 해요" if y["year"] == 2 else None,
            "트랙 심화": "비교과는 학기당 200포인트까지 쌓을 수 있어요",
            "졸업 요건": "트랙마다 졸업 인증 조건이 따로 있어요",
        }[tag]
        out.append({"year": y["year"], "tag": tag, "terms": y["terms"], "note": note})
    return out
