"""로드맵 달성 현황. 들은 과목과 저장된 로드맵(남은 학기 계획)을 학기 순서로 이어 붙여 센다."""

from datetime import datetime
from typing import Any

from app.models import Student
from app.rules.programs import calendar_term


def term_index(year: int, term: int) -> int:
    """1학년 1학기를 0으로 하는 학기 순번."""
    return (year - 1) * 2 + term - 1


def calendar_term_index(student: Student, year: int, term: int) -> int:
    """달력 연도와 학기가 학생의 몇 번째 학기인지. 학생의 지금 학기에서 떨어진 만큼 옮긴다 (입학 전이면 음수다)."""
    offset = (year - student.calendar_year) * 2 + (term - student.calendar_term)
    return term_index(student.year, student.term) + offset


def program_term_index(student: Student, program: dict[str, Any]) -> int | None:
    """비교과 프로그램의 운영 시작일이 학생의 몇 번째 학기인지. 운영 일시를 모르거나 입학 전이면 None.

    3~8월은 1학기, 9~12월은 2학기, 1~2월은 앞 해의 2학기(겨울방학)로 본다.
    """
    start = program.get("run_start")
    if not start:
        return None
    index = calendar_term_index(student, *calendar_term(datetime.fromisoformat(start)))
    return index if index >= 0 else None


def failed_terms(student: Student) -> set[tuple[int, int]]:
    """학점을 받지 못한(F, NP) 과목이 있는 달력 학기."""
    return {(int(year), int(term)) for year, term in (key.split("-") for key in student.failed_credits)}


def taken_term_index(student: Student) -> dict[tuple[int, int], int]:
    """수강한 달력 학기(연도, 학기)가 몇 번째 학기인지.

    달력 연도가 아니라 순서로 붙인다. 휴학을 하면 달력과 학년이 어긋나기 때문이다.
    가장 최근에 들은 학기는 지금 학기(수강 중)이거나 바로 앞 학기다.
    모두 F를 받아 이수 과목이 없는 학기도 다닌 학기다. 빼고 세면 앞의 학기들이 한 칸씩 밀린다.
    """
    current = term_index(student.year, student.term)
    taken_terms = sorted({(c.taken_year, c.taken_term) for c in student.courses} | failed_terms(student))
    studying = any(c.state == "in_progress" for c in student.courses)
    last = current if studying else current - 1
    return {t: max(0, last - (len(taken_terms) - 1 - i)) for i, t in enumerate(taken_terms)}


def timeline(
    student: Student,
    plan: dict[str, Any] | None,
    saved_programs: list[dict[str, Any]] | None = None,
    met: set[tuple[int, int, int]] | None = None,
) -> dict[str, Any]:
    """학기마다 계획한 과목 수와 마친 과목 수, 그리고 지금까지 교과·비교과·교외에서 계획한 것과 마친 것의 수.

    들은 학기는 달력 연도가 아니라 순서로 붙인다. 휴학을 하면 달력과 학년이 어긋나기 때문이다.
    met는 계획에 담은 과목 가운데 들은 것의 자리다 (rules/settle.py). 들은 과목으로 이미 세므로 계획에서는 세지 않는다.
    비교과와 교외는 종정시에서 온 활동 기록과, 학생이 지난 학기에 했다고 적은 것만 마친 것으로 센다.
    교외에는 자격증을 함께 센다.
    """
    current = term_index(student.year, student.term)
    index_of = taken_term_index(student)

    total: dict[int, int] = {}
    done: dict[int, int] = {}
    for c in student.courses:
        i = index_of[(c.taken_year, c.taken_term)]
        total[i] = total.get(i, 0) + 1
        if c.state == "done":
            done[i] = done.get(i, 0) + 1
    # 지금 학기까지의 계획에 담긴 비교과와 교외 활동
    extra = {"비교과": 0, "교외": 0}
    for t in (plan or {}).get("terms", []):
        i = term_index(t["year"], t["term"])
        courses = sum(
            1
            for n, item in enumerate(t["items"])
            if item["lane"] == "교과" and (t["year"], t["term"], n) not in (met or set())
        )
        total[i] = total.get(i, 0) + courses
        if i <= current:
            for item in t["items"]:
                if item["lane"] in ("비교과", "자격증", "교외"):  # 학점 인정 항목은 활동으로 세지 않는다
                    extra["비교과" if item["lane"] == "비교과" else "교외"] += 1
    for program in saved_programs or []:
        placed = program_term_index(student, program)
        if placed is not None and placed <= current:
            extra["비교과"] += 1
    records = {"비교과": 0, "교외": 0}
    for activity in student.activities:
        records["비교과" if activity.kind == "비교과" else "교외"] += 1
    for past in student.past_activities:  # 학생이 지난 학기에 했다고 적은 것
        records["비교과" if past.lane == "비교과" else "교외"] += 1

    count = max(8, max(total, default=0) + 1)
    terms: list[dict[str, Any]] = []
    for i in range(count):
        n, d = total.get(i, 0), done.get(i, 0)
        terms.append(
            {
                "label": f"{i // 2 + 1}-{i % 2 + 1}",
                "planned": n,
                "done": d,
                "percent": round(d / n * 100) if n else 0,
                "state": "past" if i < current else "current" if i == current else "future",
            }
        )
    so_far = terms[: current + 1]
    lanes = [{"label": "교과", "planned": sum(t["planned"] for t in so_far), "done": sum(t["done"] for t in so_far)}]
    for label in ("비교과", "교외"):
        lanes.append({"label": label, "planned": extra[label] + records[label], "done": records[label]})
    planned = sum(lane["planned"] for lane in lanes)
    finished = sum(lane["done"] for lane in lanes)
    return {
        "terms": terms,
        "lanes": lanes,
        "planned": planned,
        "done": finished,
        "rate": round(finished / planned * 100) if planned else None,
    }


def graduating_term(student: Student, plan: dict[str, Any] | None) -> dict[str, Any]:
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
