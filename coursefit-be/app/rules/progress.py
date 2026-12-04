"""로드맵 달성 현황. 들은 과목과 저장된 로드맵(남은 학기 계획)을 학기 순서로 이어 붙여 센다."""

from typing import Any

from app.models import Student


def term_index(year: int, term: int) -> int:
    """1학년 1학기를 0으로 하는 학기 순번."""
    return (year - 1) * 2 + term - 1


def taken_term_index(student: Student) -> dict[tuple[int, int], int]:
    """수강한 달력 학기(연도, 학기)가 몇 번째 학기인지.

    달력 연도가 아니라 순서로 붙인다. 휴학을 하면 달력과 학년이 어긋나기 때문이다.
    가장 최근에 들은 학기는 지금 학기(수강 중)이거나 바로 앞 학기다.
    """
    current = term_index(student.year, student.term)
    taken_terms = sorted({(c.taken_year, c.taken_term) for c in student.courses})
    studying = any(c.state == "in_progress" for c in student.courses)
    last = current if studying else current - 1
    return {t: max(0, last - (len(taken_terms) - 1 - i)) for i, t in enumerate(taken_terms)}


def timeline(student: Student, plan: dict[str, Any] | None) -> dict[str, Any]:
    """학기마다 계획한 과목 수와 마친 과목 수.

    들은 학기는 달력 연도가 아니라 순서로 붙인다. 휴학을 하면 달력과 학년이 어긋나기 때문이다.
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
    for t in (plan or {}).get("terms", []):
        i = term_index(t["year"], t["term"])
        courses = sum(1 for item in t["items"] if item["lane"] == "교과")
        total[i] = total.get(i, 0) + courses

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
    planned = sum(t["planned"] for t in so_far)
    finished = sum(t["done"] for t in so_far)
    return {
        "terms": terms,
        "planned": planned,
        "done": finished,
        "rate": round(finished / planned * 100) if planned else None,
    }
