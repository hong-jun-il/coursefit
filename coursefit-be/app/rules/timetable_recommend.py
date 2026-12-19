"""시간표 추천 (시안 5g 추천 옵션, 5i 추천 결과). 받은 값만으로 결과가 정해진다.

꼭 지키는 것과 순위를 정해 두고, 그 안에서 가장 좋은 조합을 CP-SAT(구글 OR-Tools의 제약 풀이 도구)으로 찾는다.
AI가 고르는 것이 아니라 아래 규칙을 식으로 옮겨 푸는 것이다.

꼭 지키는 것
- 학점은 최대 학점을 넘지 않는다. 모자라는 것은 괜찮다.
- 한 과목은 분반 하나만, 시간이 겹치지 않게 넣는다.
- 주간 학생에게 야간 분반은 넣지 않는다. 빼고 싶은 시간에 걸리는 분반도 넣지 않는다.
- 꼭 넣을 과목은 모두 넣는다. 다 넣을 수 없으면 결과가 없다.

- 이름이 같은 과목은 과목코드가 달라도 하나만 넣는다.
- 알아서 채우는 교양은 교양 요건과 자유선택(졸업학점만 부족한 몫)이 부족한 만큼만 넣는다.
- 이미 들은 과목을 꼭 넣을 과목으로 고르면 재수강이다. 최대 학점에는 들어가지만 졸업요건을 메우지는 않는다.

순위 (앞의 것이 같을 때만 뒤의 것을 본다)
1. 졸업까지 남은 학점을 많이 줄일수록
2. 전공의 부족한 줄(전공기초, 전공필수, 트랙 학점)을 많이 메울수록.
   전공은 열리는 학기가 정해져 있어 교양보다 먼저 채운다.
   전공기초와 전공필수는 제 줄과 트랙 학점을 함께 메워 두 번 세므로 전공선택보다 앞선다.
3. 교양의 부족한 줄(교양필수, 선택필수교양, 교양 학점)과 졸업학점을 많이 메울수록
4. 등교일이 적을수록
5. 수업 사이의 빈 시간이 적을수록
6. 학점이 적을수록. 여기까지 같다면 필요 없는 과목을 더 넣지 않는다
"""

from collections.abc import Sequence
from dataclasses import dataclass, field
from typing import Any

from ortools.sat.python import cp_model

from app.catalog import Catalog, ipp_only, norm
from app.models import Student
from app.rules.graduation import check
from app.rules.timetable import night_locked, overlaps

UNIT = 2  # 학점을 정수로 다루려고 2를 곱한다
DAY = 24 * 60
MAJOR = {"전기": "basic", "전필": "required", "전선": "elective"}
MAJOR_KO = {v: k for k, v in MAJOR.items()}
# 학생이 직접 신청할 수 없는 분반 (종정시 강의시간표의 비고)
NOT_OPEN = ("학과신청", "군사학")
# 한 번 풀 때 쓰는 시간과, 추천 전체에 쓰는 시간 (초)
SOLVE_SECONDS = 2.0
TOTAL_SECONDS = 8.0


@dataclass
class Options:
    cap: int  # 최대 학점
    must: Sequence[str] = ()  # 꼭 넣을 과목의 과목코드
    fill: bool = True  # 남은 학점을 추천 과목으로 채울지
    blocked: Sequence[dict[str, int]] = ()  # 빼고 싶은 시간 [{"day", "start", "end"}]
    online: bool = True  # 시간이 정해지지 않은 온라인 강의도 넣을지
    limit: int = 20  # 돌려줄 시간표 수


@dataclass
class Course:
    """추천에 쓸 과목 하나. sections는 고를 수 있는 분반이고, 시간이 같은 분반은 하나만 남긴다."""

    code: str
    name: str
    credits: float
    kind: str  # major | lbasic | lsel | lfree | other
    # 전공 과목이 들어갈 수 있는 트랙과 그 트랙에서의 이수구분. 두 트랙에 모두 있으면 둘 다 적는다
    places: dict[int, str] = field(default_factory=dict)
    category: str | None = None  # 교필 | 선필교 | 일교
    must: bool = False
    retake: bool = False  # 이미 들은 과목이다. 새로 느는 학점이 없다
    sections: list[dict[str, Any]] = field(default_factory=list)


def needs(student: Student, catalog: Catalog, term: str) -> dict[str, Any]:
    """그 학기를 뺀 이수내역으로 본 부족 학점. 그 학기에 듣고 있는 과목은 새로 짜는 것이라 들은 것으로 치지 않는다."""
    year, half = (int(x) for x in term.split("-"))
    courses = [c for c in student.courses if (c.taken_year, c.taken_term) != (year, half)]
    result = check(student, catalog, courses=courses)
    lib = result["liberal"]
    return {
        "taken": {key for c in courses for key in (c.code, norm(c.name)) if key},
        "tracks": {
            t["slot"]: {
                "unit_id": t["unit_id"],
                "basic": t["basic"]["short"],
                "required": t["required"]["short"],
                "subtotal": t["subtotal"]["short"],
            }
            for t in result["tracks"]
        },
        "liberal": lib
        and {
            "basic": lib["basic"]["short"],
            "selective": lib["selective"]["short"],
            "total": lib["total"]["short"],
            "need": lib["need"],
            # 아직 안 들은 분야. 열린 강의의 분야는 자료에 없어 추천으로 줄이지 못한다
            "areas": max(0, lib["areas"]["required"] - lib["areas"]["earned"]) * 2,
        },
        "total": result["total"]["short"],
        # 전공과 교양을 다 채우고도 모자라는 졸업학점. 어떤 과목으로 채워도 된다
        "free": result["free_credits_needed"],
        "remaining": result["remaining_credits"],
    }


def _basic_names(student: Student, catalog: Catalog) -> set[str]:
    """추천해도 되는 교양필수 과목. 과목이 정해진 학번(24학번 이후)만 있다.

    그해 신입생의 교양필수는 학교가 반을 배정하므로 추천하지 않는다. 영어는 수준별 분반이라 이름이 달라 여기서 빠진다.
    """
    rule = catalog.liberal_rule(student.cohort) or {}
    if rule.get("bulk_enroll") and student.year == 1 and student.cohort == student.calendar_year:
        return set()
    undeclared = catalog.admission_units[student.admission_unit_id]["kind"] == "undeclared"
    return {norm((undeclared and c.get("undeclared_alt")) or c["name"]) for c in rule.get("basic_courses", [])}


def _place(row: dict[str, Any], catalog: Catalog, need: dict[str, Any]) -> tuple[str, dict[int, str], str | None, int]:
    """과목이 졸업요건의 어디에 들어가는지: (갈래, 트랙마다의 이수구분, 교양의 이수구분, 편성 학년).

    편성표를 먼저 보고, 없으면 강의시간표의 구분을 본다.
    """
    places: dict[int, str] = {}
    years: list[int] = []
    for slot, track in need["tracks"].items():
        hit = catalog.lookup(track["unit_id"], row["code"], row["name"])
        if hit:
            places[slot] = MAJOR_KO[hit["category"]]
            years.append(hit["year"] or 0)
            continue
        unit = next((u for u in row["units"] if u["unit_id"] == track["unit_id"] and u["category"] in MAJOR), None)
        if unit:
            places[slot] = unit["category"]
            years.append(unit["grade"])
    if places:
        # 전공기초는 그 트랙에만 넣는다 (졸업요건 판정과 같게)
        basic = {slot: cat for slot, cat in places.items() if cat == "전기"}
        return "major", basic or places, None, min(years)
    for unit in row["units"]:
        kind = {"교양필수": "lbasic", "선택필수교양": "lsel", "일반교양": "lfree"}.get(unit["major_name"])
        if kind:
            return kind, {}, unit["category"], unit["grade"]
    return "other", {}, None, 0


def _credits(row: dict[str, Any], need: dict[str, Any], places: dict[int, str]) -> float:
    units = row["units"]
    mine = {need["tracks"][slot]["unit_id"] for slot in places}
    return float(next((u["credits"] for u in units if u["unit_id"] in mine), units[0]["credits"]))


def _wanted(course: Course, year: int, student: Student, need: dict[str, Any], basics: set[str]) -> bool:
    """알아서 채울 과목인지. 부족한 요건을 메우는 과목만 넣는다."""
    lib = need["liberal"]
    if course.kind == "major":
        line = {"전기": "basic", "전필": "required", "전선": "subtotal"}
        short = need["total"] or any(
            need["tracks"][slot]["subtotal"] or need["tracks"][slot][line[cat]] for slot, cat in course.places.items()
        )
        # 내 학년보다 높은 학년의 과목은 먼저 권하지 않는다
        return bool(short) and year <= student.year and not ipp_only({"name": course.name})
    if course.kind == "lbasic":
        return bool(lib and lib["basic"]) and norm(course.name) in basics
    # 졸업학점만 부족한 몫은 전공과 교양을 가리지 않고 채운다. 그 가운데 등교일과 빈 시간이 적은 것이 뽑힌다
    if course.kind == "lsel":
        return bool(need["free"] or (lib and (lib["selective"] or lib["total"])))
    if course.kind == "lfree":
        return bool(need["free"] or (lib and lib["total"]))
    return False


def candidates(
    student: Student, catalog: Catalog, rows: Sequence[dict[str, Any]], need: dict[str, Any], options: Options
) -> tuple[list[Course], list[str]]:
    """추천에 쓸 과목들과, 꼭 넣으려 했지만 넣을 수 있는 분반이 없는 과목의 코드."""
    must = set(options.must)
    basics = _basic_names(student, catalog)
    found: dict[str, Course] = {}
    seen: dict[str, set[Any]] = {}
    for row in rows:
        if not row["units"] or night_locked(row, student.day_night):
            continue
        timed = bool(row["times"])
        if timed and overlaps(row["times"], options.blocked):
            continue
        code = row["code"]
        if code not in must:
            if code in need["taken"] or norm(row["name"]) in need["taken"] or not options.fill:
                continue
            # 시간이 없는 분반은 온라인 강의만 넣는다 (현장실습처럼 시간표에 없는 과목은 넣지 않는다)
            if not timed and not (row["method"] == "온라인100%" and options.online):
                continue
            if row["remark"] in NOT_OPEN or (row["grade_limit"] and row["grade_limit"] != student.year):
                continue
        course = found.get(code)
        if course is None:
            kind, places, category, year = _place(row, catalog, need)
            again = code in need["taken"] or norm(row["name"]) in need["taken"]
            course = Course(code, row["name"], _credits(row, need, places), kind, places, category, code in must, again)
            if not course.must and not _wanted(course, year, student, need, basics):
                continue
            found[code] = course
        # 시간이 같은 분반은 서로 바꿔도 결과가 같다. 앞 분반 하나만 둔다
        key = tuple(sorted((t["day"], t["start"], t["end"]) for t in row["times"]))
        if key not in seen.setdefault(code, set()):
            seen[code].add(key)
            course.sections.append(row)
    return list(found.values()), sorted(must - set(found))


def _minutes(times: Sequence[dict[str, Any]], day: int) -> int:
    return sum(t["end"] - t["start"] for t in times if t["day"] == day)


def recommend(courses: Sequence[Course], need: dict[str, Any], options: Options) -> list[dict[str, Any]]:
    """순위대로 놓은 시간표들. 과목 구성이 같은 것은 하나만 나온다 (그 가운데 가장 좋은 분반 조합)."""
    model = cp_model.CpModel()
    take = [model.new_bool_var(f"c{i}") for i in range(len(courses))]
    pick: list[tuple[int, dict[str, Any], cp_model.IntVar]] = []
    for i, course in enumerate(courses):
        mine = [(i, s, model.new_bool_var(f"s{i}_{n}")) for n, s in enumerate(course.sections)]
        pick += mine
        model.add(sum(v for _, _, v in mine) == take[i])
        if course.must:
            model.add(take[i] == 1)
    load = [round(c.credits * UNIT) for c in courses]
    model.add(sum(w * t for w, t in zip(load, take, strict=True)) <= options.cap * UNIT)
    # 졸업요건을 메우는 학점. 재수강은 새로 느는 학점이 없다
    weight = [0 if c.retake else w for c, w in zip(courses, load, strict=True)]
    names: dict[str, list[Any]] = {}
    for course, var in zip(courses, take, strict=True):
        names.setdefault(norm(course.name), []).append(var)
    for same in names.values():
        if len(same) > 1:
            model.add_at_most_one(same)

    # 시간이 겹치지 않게: 요일마다 시간을 잘게 나누고, 그 조각에 걸친 분반은 하나만 고른다
    used = sorted({t["day"] for _, s, _ in pick for t in s["times"]})
    seen: set[tuple[int, ...]] = set()
    for day in used:
        slots = [(t["start"], t["end"], n) for n, (_, s, _) in enumerate(pick) for t in s["times"] if t["day"] == day]
        marks = sorted({m for a, b, _ in slots for m in (a, b)})
        for a, b in zip(marks, marks[1:], strict=False):
            over = tuple(sorted({n for start, end, n in slots if start < b and a < end}))
            if len(over) > 1 and over not in seen:
                seen.add(over)
                model.add_at_most_one(pick[n][2] for n in over)

    # 두 트랙에 모두 있는 과목은 어느 트랙에 넣을지도 함께 정한다
    at: dict[tuple[int, int], Any] = {}
    for i, course in enumerate(courses):
        if len(course.places) == 1:
            at[(i, next(iter(course.places)))] = take[i]
        elif course.places:
            for slot in course.places:
                at[(i, slot)] = model.new_bool_var(f"t{i}_{slot}")
            model.add(sum(at[(i, slot)] for slot in course.places) == take[i])

    def credits(test: Any) -> Any:
        return sum(w * t for w, t, c in zip(weight, take, courses, strict=True) if test(c))

    def major(slot: int, category: str | None = None) -> Any:
        """그 트랙에 넣은 전공 학점. category를 주면 그 이수구분만."""
        return sum(
            weight[i] * var
            for (i, where), var in at.items()
            if where == slot and category in (None, courses[i].places[slot])
        )

    def short(value: float) -> int:
        return round(value * UNIT)

    def left(name: str, limit: int, got: Any) -> cp_model.IntVar:
        """got을 채우고도 남는 부족분 (0 이상)."""
        var = model.new_int_var(0, limit, name)
        model.add(var >= limit - got)
        return var

    # 메운 줄마다의 학점. 전공의 줄과, 교양·졸업학점의 줄을 따로 모은다
    lines: dict[str, list[Any]] = {"major": [], "rest": []}
    tops = {"major": 0, "rest": 0}

    def fill(group: str, name: str, limit: int, got: Any) -> None:
        if limit > 0:
            tops[group] += limit
            var = model.new_int_var(0, limit, name)
            model.add(var <= got)
            lines[group].append(var)

    # 1순위: 졸업까지 남은 학점 (app/rules/graduation.py의 remaining_credits와 같은 셈)
    parts: list[Any] = []
    for slot, track in need["tracks"].items():
        basic, required, whole = major(slot, "전기"), major(slot, "전필"), major(slot)
        sub = short(max(track["subtotal"], track["basic"] + track["required"]))
        rest = model.new_int_var(0, sub, f"need{slot}")
        model.add(rest >= short(track["subtotal"]) - whole)
        model.add(
            rest
            >= left(f"b{slot}", short(track["basic"]), basic) + left(f"q{slot}", short(track["required"]), required)
        )
        parts.append(rest)
        fill("major", f"fb{slot}", short(track["basic"]), basic)
        fill("major", f"fq{slot}", short(track["required"]), required)
        fill("major", f"fs{slot}", short(track["subtotal"]), whole)
    lib = need["liberal"]
    # 알아서 채우는 교양은 교양 요건과 자유선택이 부족한 만큼만 (3학점 과목 하나를 넘기지 않게 올림한다)
    step = 3 * UNIT
    room = short((lib["need"] if lib else 0) + need["free"])
    model.add(credits(lambda c: c.kind in ("lbasic", "lsel", "lfree") and not c.must) <= -(-room // step) * step)
    if lib:
        model.add(credits(lambda c: c.kind == "lbasic" and not c.must) <= -(-short(lib["basic"]) // step) * step)
        basic = credits(lambda c: c.kind == "lbasic")
        selective = credits(lambda c: c.kind == "lsel")
        whole = credits(lambda c: c.kind in ("lbasic", "lsel", "lfree"))
        areas = short(lib["areas"])
        sel = model.new_int_var(areas, max(areas, short(lib["selective"])), "lsel")
        model.add(sel >= short(lib["selective"]) - selective)
        top = max(short(lib["total"]), short(lib["basic"]) + max(areas, short(lib["selective"])))
        rest = model.new_int_var(0, top, "lneed")
        model.add(rest >= short(lib["total"]) - whole)
        model.add(rest >= left("lb", short(lib["basic"]), basic) + sel)
        parts.append(rest)
        fill("rest", "flb", short(lib["basic"]), basic)
        fill("rest", "fls", short(lib["selective"]), selective)
        fill("rest", "flt", short(lib["total"]), whole)
    everything = credits(lambda c: True)
    remaining = model.new_int_var(0, short(need["remaining"]), "remaining")
    model.add(remaining >= short(need["total"]) - everything)
    model.add(remaining >= sum(parts))
    fill("rest", "ft", short(need["total"]), everything)

    # 3순위 등교일, 4순위 빈 시간
    days, gaps = [], []
    for day in used:
        on = model.new_bool_var(f"d{day}")
        first = model.new_int_var(0, DAY, f"a{day}")
        last = model.new_int_var(0, DAY, f"z{day}")
        span = model.new_int_var(0, DAY, f"w{day}")
        busy = []
        for _, section, var in pick:
            here = [t for t in section["times"] if t["day"] == day]
            if not here:
                continue
            model.add(on >= var)
            model.add(first <= DAY - (DAY - min(t["start"] for t in here)) * var)
            model.add(last >= max(t["end"] for t in here) * var)
            busy.append(_minutes(here, day) * var)
        model.add(span >= last - first)
        days.append(on)
        gaps.append(span - sum(busy))

    # 앞 순위의 1이 뒤 순위를 모두 합친 것보다 크게 무게를 준다
    w_gap = options.cap * UNIT + 1
    w_day = (len(used) * DAY + 1) * w_gap
    w_rest = len(used) * w_day + len(used) * DAY * w_gap + w_gap
    w_major = w_rest * (tops["rest"] + 1)
    w_left = w_major * (tops["major"] + 1)
    model.maximize(
        -w_left * remaining
        + w_major * sum(lines["major"])
        + w_rest * sum(lines["rest"])
        - w_day * sum(days)
        - w_gap * sum(gaps)
        - sum(w * t for w, t in zip(load, take, strict=True))
    )

    solver = cp_model.CpSolver()
    solver.parameters.max_time_in_seconds = SOLVE_SECONDS
    solver.parameters.num_workers = 1  # 같은 조건이면 같은 결과가 나오게 한다
    solver.parameters.random_seed = 1
    out: list[dict[str, Any]] = []
    spent = 0.0
    while len(out) < options.limit and spent < TOTAL_SECONDS:
        status = solver.solve(model)
        spent += solver.wall_time
        if status not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
            break
        chosen = [(i, courses[i], section) for i, section, var in pick if solver.value(var)]
        track = {i: slot for (i, slot), var in at.items() if solver.value(var)}
        if not chosen:
            break
        out.append(
            {
                "sections": [
                    {
                        **{k: s[k] for k in ("id", "code", "section", "name", "professor", "times", "method")},
                        "credits": c.credits,
                        "slot": track.get(i),
                        "category": c.places[track[i]] if i in track else c.category,
                        "must": c.must,
                    }
                    for i, c, s in sorted(chosen, key=lambda p: p[1].name)
                ],
                "credits": sum(c.credits for _, c, _ in chosen),
                "days": sorted({t["day"] for _, _, s in chosen for t in s["times"]}),
                "gap": sum(solver.value(g) for g in gaps),
                "remaining": solver.value(remaining) / UNIT,
                "exact": status == cp_model.OPTIMAL,
            }
        )
        # 같은 과목 구성은 다시 나오지 않게 한다
        model.add(sum(1 - t if solver.value(t) else t for t in take) >= 1)
    return out
