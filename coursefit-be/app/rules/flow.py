"""온보딩 갈래와 단계. 화면마다 플래그를 두지 않고 '그 단계가 만드는 데이터가 있는가'로 완료를 판단한다."""

from collections.abc import Callable

from app.catalog import Catalog
from app.models import Branch, Onboarding, Student


def decide_branch(student: Student, catalog: Catalog) -> Branch:
    """위에서부터 처음 맞는 조건을 쓴다."""
    kind = catalog.admission_units[student.admission_unit_id]["kind"]
    if kind == "undeclared" and not student.program.track1:
        return "undeclared"
    if kind in ("department", "major"):
        return "dept_major"
    if student.program.status == "confirmed" and student.program.track1:
        return "confirmed"
    if not student.courses:
        return "freshman"
    return "first_year_done"


def test_done(ob: Onboarding, catalog: Catalog) -> bool:
    from app.rules.interest import test_result  # 순환 참조를 피하려고 여기서 불러온다

    if len(ob.test.answers) < len(catalog.test["questions"]):
        return False
    return not test_result(ob.test, catalog)["needs_choice"]


def step_ids(ob: Onboarding) -> list[str]:
    if ob.branch == "confirmed":
        return ["summary", "interest", *(["test"] if ob.interest_unknown else []), "draft"]
    if ob.branch in ("freshman", "undeclared"):
        return ["rules", *(["test"] if ob.way != "browse" else []), "track1", "track2", "picks"]
    if ob.branch == "first_year_done":
        return ["analysis", "track1", "track2", "draft"]
    return ["rules", *([] if ob.single else ["track2"]), "draft"]  # dept_major


def _done_checks(ob: Onboarding, catalog: Catalog) -> dict[str, Callable[[], bool]]:
    passed = lambda step: lambda: step in ob.passed  # noqa: E731  확인만 하고 넘어가는 단계
    return {
        "summary": passed("summary"),
        "analysis": passed("analysis"),
        "rules": passed("rules"),
        "interest": lambda: bool(ob.interest_fields) or ob.interest_unknown,
        "test": lambda: test_done(ob, catalog),
        "track1": lambda: ob.track1 is not None,
        "track2": lambda: bool(ob.track2_ids),
        "picks": lambda: ob.completed_at is not None,
        "draft": lambda: ob.completed_at is not None,
    }


def state(ob: Onboarding, catalog: Catalog) -> dict:
    checks = _done_checks(ob, catalog)
    steps = [{"id": s, "done": checks[s]()} for s in step_ids(ob)]
    current = next((s["id"] for s in steps if not s["done"]), None)
    return {
        "branch": ob.branch,
        "steps": steps,
        "current": current,
        "completed": ob.completed_at is not None,
        "completed_at": ob.completed_at,
    }
