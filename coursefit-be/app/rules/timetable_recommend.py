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
  영어로 하는 강의와 유학생을 위한 한국어 과목으로 보이는 것은 넣지 않는다.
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

import re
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
    limit: int = 10  # 돌려줄 시간표 수. 하나 찾을 때마다 새로 풀어서 CPU가 이만큼 든다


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


def _for_others(name: str) -> bool:
    """알아서 넣지 않을 교양: 영어로 하는 강의와, 외국인 유학생을 위한 한국어 과목으로 보이는 것.

    수강 대상은 강의시간표에 없어서 이름으로 가려낸다. 괄호 앞에 한글이 없거나 "한국어"로 시작하는 이름이다.
    듣고 싶으면 꼭 넣을 과목으로 고르면 된다.
    """
    return not re.search("[가-힣]", name.split("(")[0]) or name.startswith("한국어")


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
    if _for_others(course.name):
        return False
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


@dataclass
class _Problem:
    """풀 문제 하나: 식을 담는 모델과, 과목·분반마다의 변수."""

    courses: Sequence[Course]
    model: cp_model.CpModel
    take: list[cp_model.IntVar]  # 과목을 넣는지
    pick: list[tuple[int, dict[str, Any], cp_model.IntVar]]  # (과목 순번, 분반, 그 분반을 고르는지)
    load: list[int]  # 최대 학점에 드는 학점
    gain: list[int]  # 졸업요건을 메우는 학점. 재수강은 새로 느는 학점이 없어 0이다
    # (과목 순번, 트랙) → 그 트랙에 넣는지. 두 트랙에 모두 있는 과목만 따로 고른다
    at: dict[tuple[int, int], Any] = field(default_factory=dict)

    def credits(self, test: Any) -> Any:
        """test에 맞는 과목 가운데 넣은 것의, 졸업요건을 메우는 학점."""
        return sum(w * t for w, t, c in zip(self.gain, self.take, self.courses, strict=True) if test(c))

    def major(self, slot: int, category: str | None = None) -> Any:
        """그 트랙에 넣은 전공 학점. category를 주면 그 이수구분만."""
        return sum(
            self.gain[i] * var
            for (i, where), var in self.at.items()
            if where == slot and category in (None, self.courses[i].places[slot])
        )

    def left(self, name: str, limit: int, got: Any) -> cp_model.IntVar:
        """got을 채우고도 남는 부족분 (0 이상)."""
        var = self.model.new_int_var(0, limit, name)
        self.model.add(var >= limit - got)
        return var


@dataclass
class _Lines:
    """부족한 줄들을 메운 학점과, 다 메웠을 때의 합."""

    filled: list[Any] = field(default_factory=list)
    top: int = 0

    def add(self, problem: _Problem, name: str, limit: int, got: Any) -> None:
        if limit > 0:
            var = problem.model.new_int_var(0, limit, name)
            problem.model.add(var <= got)
            self.filled.append(var)
            self.top += limit


def _short(value: float) -> int:
    return round(value * UNIT)


def _start(courses: Sequence[Course], options: Options) -> _Problem:
    """과목과 분반을 고르는 변수를 만들고, 꼭 지키는 것 가운데 시간과 상관없는 것을 건다."""
    model = cp_model.CpModel()
    take = [model.new_bool_var(f"c{i}") for i in range(len(courses))]
    pick: list[tuple[int, dict[str, Any], cp_model.IntVar]] = []
    for i, course in enumerate(courses):
        mine = [(i, s, model.new_bool_var(f"s{i}_{n}")) for n, s in enumerate(course.sections)]
        pick += mine
        model.add(sum(v for _, _, v in mine) == take[i])  # 넣은 과목은 분반 하나
        if course.must:
            model.add(take[i] == 1)
    load = [_short(c.credits) for c in courses]
    model.add(sum(w * t for w, t in zip(load, take, strict=True)) <= options.cap * UNIT)
    gain = [0 if c.retake else w for c, w in zip(courses, load, strict=True)]
    names: dict[str, list[Any]] = {}
    for course, var in zip(courses, take, strict=True):
        names.setdefault(norm(course.name), []).append(var)
    for same in names.values():
        if len(same) > 1:
            model.add_at_most_one(same)
    return _Problem(courses, model, take, pick, load, gain)


def _no_overlap(problem: _Problem) -> list[int]:
    """시간이 겹치지 않게 한다: 요일마다 시간을 잘게 나누고, 그 조각에 걸친 분반은 하나만 고른다.

    수업이 있는 요일들을 돌려준다.
    """
    pick = problem.pick
    used = sorted({t["day"] for _, s, _ in pick for t in s["times"]})
    seen: set[tuple[int, ...]] = set()
    for day in used:
        slots = [(t["start"], t["end"], n) for n, (_, s, _) in enumerate(pick) for t in s["times"] if t["day"] == day]
        marks = sorted({m for a, b, _ in slots for m in (a, b)})
        for a, b in zip(marks, marks[1:], strict=False):
            over = tuple(sorted({n for start, end, n in slots if start < b and a < end}))
            if len(over) > 1 and over not in seen:
                seen.add(over)
                problem.model.add_at_most_one(pick[n][2] for n in over)
    return used


def _choose_tracks(problem: _Problem) -> None:
    """두 트랙에 모두 있는 과목은 어느 트랙에 넣을지도 함께 정한다."""
    for i, course in enumerate(problem.courses):
        if len(course.places) == 1:
            problem.at[(i, next(iter(course.places)))] = problem.take[i]
        elif course.places:
            for slot in course.places:
                problem.at[(i, slot)] = problem.model.new_bool_var(f"t{i}_{slot}")
            problem.model.add(sum(problem.at[(i, slot)] for slot in course.places) == problem.take[i])


def _major_left(problem: _Problem, need: dict[str, Any], lines: _Lines) -> list[Any]:
    """트랙마다 채우고도 남는 전공 학점. 메운 줄은 lines에 모은다."""
    model, out = problem.model, []
    for slot, track in need["tracks"].items():
        basic, required, whole = problem.major(slot, "전기"), problem.major(slot, "전필"), problem.major(slot)
        top = _short(max(track["subtotal"], track["basic"] + track["required"]))
        rest = model.new_int_var(0, top, f"need{slot}")
        model.add(rest >= _short(track["subtotal"]) - whole)
        basic_left = problem.left(f"b{slot}", _short(track["basic"]), basic)
        required_left = problem.left(f"q{slot}", _short(track["required"]), required)
        model.add(rest >= basic_left + required_left)
        out.append(rest)
        lines.add(problem, f"fb{slot}", _short(track["basic"]), basic)
        lines.add(problem, f"fq{slot}", _short(track["required"]), required)
        lines.add(problem, f"fs{slot}", _short(track["subtotal"]), whole)
    return out


def _liberal_left(problem: _Problem, need: dict[str, Any], lines: _Lines) -> list[Any]:
    """채우고도 남는 교양 학점 (기준을 모르는 학번은 없다). 알아서 채우는 교양의 상한도 여기서 건다."""
    model, lib = problem.model, need["liberal"]
    # 알아서 채우는 교양은 교양 요건과 자유선택이 부족한 만큼만 (3학점 과목 하나를 넘기지 않게 올림한다)
    step = 3 * UNIT
    room = _short((lib["need"] if lib else 0) + need["free"])
    model.add(
        problem.credits(lambda c: c.kind in ("lbasic", "lsel", "lfree") and not c.must) <= -(-room // step) * step
    )
    if not lib:
        return []
    model.add(problem.credits(lambda c: c.kind == "lbasic" and not c.must) <= -(-_short(lib["basic"]) // step) * step)
    basic = problem.credits(lambda c: c.kind == "lbasic")
    selective = problem.credits(lambda c: c.kind == "lsel")
    whole = problem.credits(lambda c: c.kind in ("lbasic", "lsel", "lfree"))
    # 아직 안 들은 분야는 추천으로 줄이지 못하므로 그만큼은 늘 남는다
    areas = _short(lib["areas"])
    sel = model.new_int_var(areas, max(areas, _short(lib["selective"])), "lsel")
    model.add(sel >= _short(lib["selective"]) - selective)
    top = max(_short(lib["total"]), _short(lib["basic"]) + max(areas, _short(lib["selective"])))
    rest = model.new_int_var(0, top, "lneed")
    model.add(rest >= _short(lib["total"]) - whole)
    model.add(rest >= problem.left("lb", _short(lib["basic"]), basic) + sel)
    lines.add(problem, "flb", _short(lib["basic"]), basic)
    lines.add(problem, "fls", _short(lib["selective"]), selective)
    lines.add(problem, "flt", _short(lib["total"]), whole)
    return [rest]


def _week(problem: _Problem, used: Sequence[int]) -> tuple[list[Any], list[Any]]:
    """요일마다 (학교에 가는지, 수업 사이의 빈 시간)."""
    model = problem.model
    days, gaps = [], []
    for day in used:
        on = model.new_bool_var(f"d{day}")
        first = model.new_int_var(0, DAY, f"a{day}")
        last = model.new_int_var(0, DAY, f"z{day}")
        span = model.new_int_var(0, DAY, f"w{day}")
        busy = []
        for _, section, var in problem.pick:
            here = [t for t in section["times"] if t["day"] == day]
            if not here:
                continue
            model.add(on >= var)
            model.add(first <= DAY - (DAY - min(t["start"] for t in here)) * var)
            model.add(last >= max(t["end"] for t in here) * var)
            busy.append(sum(t["end"] - t["start"] for t in here) * var)
        model.add(span >= last - first)
        days.append(on)
        gaps.append(span - sum(busy))
    return days, gaps


def _score(ranks: Sequence[tuple[int, Any, int]]) -> Any:
    """순위를 하나의 점수로 합친다. ranks는 앞 순위부터 (방향, 값, 값이 가장 클 때)이다.

    방향은 클수록 좋으면 1, 작을수록 좋으면 -1이다.
    뒤 순위부터 무게를 곱해 올라가서, 앞 순위의 1이 뒤 순위를 모두 합친 것보다 크다.
    """
    score: Any = 0
    weight = 1
    for way, value, top in reversed(ranks):
        score += way * weight * value
        weight *= top + 1
    return score


def _timetable(problem: _Problem, solver: cp_model.CpSolver) -> dict[str, Any] | None:
    """풀이가 고른 시간표. 아무것도 고르지 않았으면 None."""
    chosen = [(i, problem.courses[i], section) for i, section, var in problem.pick if solver.value(var)]
    if not chosen:
        return None
    track = {i: slot for (i, slot), var in problem.at.items() if solver.value(var)}
    return {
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
    }


def recommend(courses: Sequence[Course], need: dict[str, Any], options: Options) -> list[dict[str, Any]]:
    """순위대로 놓은 시간표들. 과목 구성이 같은 것은 하나만 나온다 (그 가운데 가장 좋은 분반 조합)."""
    problem = _start(courses, options)
    used = _no_overlap(problem)
    _choose_tracks(problem)
    model, take = problem.model, problem.take

    # 졸업까지 남은 학점 (app/rules/graduation.py의 remaining_credits와 같은 셈)
    major, rest = _Lines(), _Lines()
    parts = _major_left(problem, need, major) + _liberal_left(problem, need, rest)
    everything = problem.credits(lambda c: True)
    remaining = model.new_int_var(0, _short(need["remaining"]), "remaining")
    model.add(remaining >= _short(need["total"]) - everything)
    model.add(remaining >= sum(parts))
    rest.add(problem, "ft", _short(need["total"]), everything)

    days, gaps = _week(problem, used)
    load = sum(w * t for w, t in zip(problem.load, take, strict=True))
    model.maximize(
        _score(
            [
                (-1, remaining, _short(need["remaining"])),  # 1. 남은 학점
                (1, sum(major.filled), major.top),  # 2. 전공의 부족한 줄
                (1, sum(rest.filled), rest.top),  # 3. 교양의 부족한 줄과 졸업학점
                (-1, sum(days), len(used)),  # 4. 등교일
                (-1, sum(gaps), len(used) * DAY),  # 5. 빈 시간
                (-1, load, options.cap * UNIT),  # 6. 학점
            ]
        )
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
        found = _timetable(problem, solver) if status in (cp_model.OPTIMAL, cp_model.FEASIBLE) else None
        if found is None:
            break
        out.append(
            {
                **found,
                "gap": sum(solver.value(g) for g in gaps),
                "remaining": solver.value(remaining) / UNIT,
                "exact": status == cp_model.OPTIMAL,
            }
        )
        # 같은 과목 구성은 다시 나오지 않게 한다
        model.add(sum(1 - t if solver.value(t) else t for t in take) >= 1)
    return out
