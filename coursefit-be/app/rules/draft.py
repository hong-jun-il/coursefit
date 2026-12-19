"""로드맵 초안. 부족한 요건을 남은 학기에 채워 넣는다.

과목은 편성표의 학기(1학기·2학기)에 맞춰 놓는다. 편성 학기가 실제 개설 학기와 같다고 가정한 것이다.
"""

from typing import Any

from app.catalog import Catalog, ipp_only, norm
from app.models import Program, Student
from app.rules.graduation import check

REGULAR_YEARS = 4  # 정규 학기는 4학년 2학기까지다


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


def plan(student: Student, catalog: Catalog, program: Program | None = None) -> dict[str, Any]:
    program = program or student.program
    result = check(student, catalog, program)
    cap = catalog.rules["common"]["max_credits_per_term"]
    terms = _terms(student)
    first_year = terms[0]["year"] if terms else student.year
    unplaced = 0.0  # 채울 학기에 자리가 없어 넣지 못한 학점
    taken = {c.code or norm(c.name) for c in student.courses}
    taken_names = {norm(c.name) for c in student.courses}
    chosen: set[str] = set()
    warnings: list[str] = []

    def place(item: dict[str, Any], semester: int | None, min_year: int = 0) -> None:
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
        unplaced += item["credits"]

    # 1) 전공: 트랙마다 기초 → 필수 → 선택 순으로 부족분을 채운다.
    for tr in result["tracks"]:
        unit_id = tr["unit_id"]
        pool = [
            r for r in catalog.unit_courses(unit_id) if (r["code"] or norm(r["name"])) not in taken and not ipp_only(r)
        ]
        # 이미 지난 학년의 전공선택은 뒤로 미룬다 (2학년에게 1학년 과목을 먼저 권하지 않는다).
        pool.sort(key=lambda r: r["category"] == "elective" and (r["year"] or 0) < first_year)
        prefix = f"{tr['slot']}트랙 " if len(result["tracks"]) > 1 else ""
        need = {"basic": tr["basic"]["short"], "required": tr["required"]["short"]}
        need["elective"] = max(0, tr["subtotal"]["short"] - need["basic"] - need["required"])
        why = {
            "basic": f"{prefix}전공기초",
            "required": f"{prefix}전공필수",
            "elective": f"{prefix}학점 부족" if prefix else "전공 학점 부족",
        }
        for cat in ("basic", "required", "elective"):
            for r in pool:
                key = r["code"] or norm(r["name"])
                if need[cat] <= 0:
                    break
                if r["category"] != cat or key in chosen:
                    continue
                chosen.add(key)
                need[cat] -= r["credits"]
                place(
                    {
                        "lane": "교과",
                        "code": r["code"],
                        "name": r["name"],
                        "credits": r["credits"],
                        "reason": why[cat],
                        "offered": f"{r['year']}학년 {r['semester']}학기 편성",
                    },
                    r["semester"],
                    r["year"] or 0,
                )
            if need[cat] > 0:
                warnings.append(
                    f"{tr['name']}의 {why[cat]} {int(need[cat])}학점을 채울 과목을 편성표에서 찾지 못했어요."
                )

    def place_assigned(item: dict[str, Any], course: dict[str, Any]) -> bool:
        """학교가 배정하는 과목을 1학년 학기에 넣는다. 1·2학기 중 어느 쪽인지는 반에 달려 있어 덜 찬 학기에 둔다."""
        first = [t for t in terms if t["year"] == 1 and t["credits"] + item["credits"] <= cap]
        if not first:
            return False
        term = min(first, key=lambda t: t["credits"])
        term["items"].append(
            {**item, "reason": "교양필수 · 학교가 반을 배정해요", "offered": course.get("note"), "assigned": True}
        )
        term["credits"] += item["credits"]
        return True

    # 2) 교양과 자유선택: 과목을 특정할 수 없어 학점 자리만 잡아 둔다.
    def placeholders(credits: float, name: str, reason: str) -> None:
        while credits > 0:
            chunk = min(3, credits)
            place(
                {
                    "lane": "교과",
                    "code": None,
                    "name": name,
                    "credits": chunk,
                    "reason": reason,
                    "offered": None,
                },
                None,
            )
            credits -= chunk

    lib = result["liberal"]
    if lib:
        rule = catalog.liberal_rule(student.cohort) or {}
        undeclared = catalog.admission_units[student.admission_unit_id]["kind"] == "undeclared"
        left = lib["basic"]["short"]
        # 교양필수 과목 이름이 정해진 학번(24학번 이후)은 안 들은 과목을 이름으로 넣는다.
        # 그해 신입생의 교양필수는 학교가 반을 배정해 일괄 수강신청한다. 이전 학번인 1학년은 해당하지 않는다.
        bulk = bool(rule.get("bulk_enroll")) and student.year == 1 and student.cohort == student.calendar_year
        for course in rule.get("basic_courses", []):
            name = (undeclared and course.get("undeclared_alt")) or course["name"]
            if left <= 0 or norm(name) in taken_names or norm(course["name"]) in taken_names:
                continue
            item = {"lane": "교과", "code": None, "name": name, "credits": course["credits"]}
            # 대체 과목(상상력인재학부)은 일괄 신청 여부를 확인하지 못해 고정하지 않는다.
            if not (bulk and course.get("bulk") and name == course["name"] and place_assigned(item, course)):
                place({**item, "reason": "교양필수", "offered": course.get("note")}, None)
            left -= course["credits"]
        placeholders(max(0, left), "교양필수", "교양 부족")
        # 선택필수교양: 아직 안 들은 분야부터 채우고, 남는 학점은 분야와 상관없이 채운다.
        new_area = max(0, lib["areas"]["required"] - lib["areas"]["earned"]) * 3
        sel_need = max(lib["selective"]["short"], new_area)
        placeholders(min(sel_need, new_area), "선택필수교양", "새 분야에서 듣기")
        placeholders(max(0, sel_need - new_area), "선택필수교양", "교양 부족")
    planned = sum(t["credits"] for t in terms) + unplaced
    placeholders(max(0, result["total"]["short"] - planned), "자유선택", "졸업학점 부족")

    # 3) 비교과: 학기당 200포인트까지만 인정된다.
    points_cap = catalog.rules["common"]["points_per_term_cap"]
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
                "reason": f"비교과 {got}포인트",
                "offered": None,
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
    return {
        "program": {
            "type": program.type,
            "track1": catalog.unit_name(program.track1),
            "track2": catalog.unit_name(program.track2),
        },
        "terms": [{**t, "label": f"{t['year']}학년 {t['term']}학기" if not t["extra"] else "초과학기"} for t in shown],
        # delayed: 이 초안대로는 그때 졸업할 수 없다 (넣지 못한 학점이 있거나 이미 초과학기다)
        "graduation": {
            "year": grad_year,
            "month": month,
            "delayed": unplaced > 0 or bool(shown and shown[-1]["extra"]),
            "unplaced_credits": unplaced,
        },
        "remaining_credits": result["remaining_credits"],
        "warnings": warnings,
        "assumption": "과목은 편성표의 학기에 맞춰 넣었어요. 실제 개설 학기는 수강신청 때 확인하세요.",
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
    """초안을 학년별로 줄여 보여준다 (시안 1c-4). 학기마다 전공기초·전공필수를 먼저, 그다음 전공선택을 둔다."""
    years: dict[int, dict[str, Any]] = {}
    for term in result["terms"]:
        y = years.setdefault(
            term["year"], {"year": term["year"], "major": [], "elective": [], "liberal": 0.0, "terms": []}
        )
        first: list[str] = []  # 이 학기의 전공기초·전공필수
        rest: list[str] = []  # 이 학기의 전공선택
        y["terms"].append((term["term"], first, rest))
        for item in term["items"]:
            if item["lane"] != "교과":
                continue
            if (
                not item["code"]
                and item["offered"] is None
                and item["name"] in ("교양필수", "선택필수교양", "자유선택")
            ):
                y["liberal"] += item["credits"]
            elif "전공기초" in item["reason"] or "전공필수" in item["reason"]:
                y["major"].append(item["name"])
                first.append(item["name"])
            elif "학점 부족" in item["reason"]:
                y["elective"].append(item["name"])
                rest.append(item["name"])
            else:
                y["liberal"] += item["credits"]
    ordered = [years[k] for k in sorted(years)]
    out = []
    for i, y in enumerate(ordered):
        last = i == len(ordered) - 1
        tag = "졸업 요건" if last and len(ordered) > 1 else ("트랙 기초" if i == 0 else "트랙 심화")
        shown = (y["major"] + y["elective"])[:4]
        note = {
            "트랙 기초": "1·2트랙 신청은 1학년 2학기 11월에 해요" if y["year"] == 2 else None,
            "트랙 심화": "비교과는 학기당 200포인트까지 쌓을 수 있어요",
            "졸업 요건": "트랙마다 졸업 인증 조건이 따로 있어요",
        }[tag]
        out.append(
            {
                "year": y["year"],
                "tag": tag,
                "courses": shown,
                "more": len(y["major"]) + len(y["elective"]) - len(shown),
                "other_credits": y["liberal"],
                "terms": [{"term": t, "courses": first + rest} for t, first, rest in y["terms"] if first or rest],
                "note": note,
            }
        )
    return out
