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
        return ["summary", "draft"]
    if ob.branch in ("freshman", "undeclared"):
        if ob.way == "browse":  # 직접 둘러보기: 1트랙 후보를 담고 조합을 만든다
            return ["rules", "browse", "combos"]
        if ob.way == "test":  # 전에 테스트로 시작한 학생. 지금은 "아직 모르겠어요"를 고르면 테스트로 간다
            return ["rules", "test", "track1", "direction", "track2"]
        if ob.career_unknown:
            return ["rules", "career", "test", "track1", "direction", "track2"]
        return ["rules", "career", "job", "track1", "track2"]  # 하고 싶은 일로 찾기
    if ob.branch == "first_year_done":
        return ["analysis", "track1", "track2", "draft"]
    return ["rules", *([] if ob.single else ["direction", "track2"]), "draft"]  # dept_major


def _done_checks(ob: Onboarding, catalog: Catalog) -> dict[str, Callable[[], bool]]:
    passed = lambda step: lambda: step in ob.passed  # noqa: E731  확인만 하고 넘어가는 단계
    return {
        "summary": passed("summary"),
        "analysis": passed("analysis"),
        "rules": passed("rules"),
        "career": lambda: ob.career is not None or ob.career_unknown,
        "job": lambda: ob.job is not None,
        "test": lambda: test_done(ob, catalog),
        "track1": lambda: ob.track1 is not None,
        "direction": lambda: ob.direction is not None,
        "track2": lambda: bool(ob.track2_ids),
        "browse": lambda: bool(ob.browse_ids),
        "combos": lambda: False,
        "draft": lambda: False,
    }


def state(ob: Onboarding, catalog: Catalog) -> dict:
    checks = _done_checks(ob, catalog)
    ids = step_ids(ob)
    completed = ob.completed_at is not None
    # 마지막 단계는 온보딩을 마쳐야 끝난 것으로 본다.
    steps = [{"id": s, "done": completed if s == ids[-1] else checks[s]()} for s in ids]
    current = next((s["id"] for s in steps if not s["done"]), None)
    return {
        "branch": ob.branch,
        "steps": steps,
        "current": current,
        "completed": ob.completed_at is not None,
        "completed_at": ob.completed_at,
    }
