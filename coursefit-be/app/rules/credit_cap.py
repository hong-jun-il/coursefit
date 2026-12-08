"""한 학기에 담을 수 있는 최대 학점."""

from app.catalog import Catalog
from app.models import Student
from app.rules.graduation import gpa
from app.rules.progress import taken_term_index


def term_cap(student: Student, catalog: Catalog, index: int) -> int:
    """index번째 학기(1학년 1학기가 0)의 최대 수강신청 학점.

    기본은 18학점이다. 직전 학기에 15학점 이상 신청해 평점 4.0 이상을 받고 F가 없으면 3학점을 더 신청할 수 있다.
    직전 학기의 성적이 있어야 하므로, 성적이 나온 마지막 학기의 바로 다음 학기에만 적용된다.
    계절학기 과목은 종정시가 정규 학기에 합쳐 보여 주므로 직전 학기의 학점과 평점에 함께 들어간다.
    """
    common = catalog.rules["common"]
    base: int = common["max_credits_per_term"]
    honor = common["honor_extra"]
    graded = {(c.taken_year, c.taken_term) for c in student.courses if c.state == "done"}
    failed = {(int(year), int(term)) for year, term in (key.split("-") for key in student.failed_credits)}
    if not graded | failed:
        return base
    last = max(graded | failed)
    if last in failed or index != taken_term_index(student).get(last, -2) + 1:
        return base
    rows = [c for c in student.courses if (c.taken_year, c.taken_term) == last and c.state == "done"]
    grade = gpa(rows)
    if sum(c.credits for c in rows) < honor["min_credits"] or grade is None or grade < honor["min_gpa"]:
        return base
    return base + int(honor["credits"])
