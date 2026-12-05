"""로드맵 화면과 선배 로드맵이 함께 쓰는 조각: 내 로드맵 보기를 만들고, 공개 중이면 공개 내용을 다시 만든다."""

from typing import Any

from app.catalog import Catalog
from app.models import Student
from app.rules import roadmap, seniors
from app.rules.graduation import check
from app.store import store


def saved_program_rows(student_id: str) -> list[dict[str, Any]]:
    saved = store.saved_programs(student_id)
    return [p for p in store.programs() if p["id"] in saved]


def main_plan(student_id: str) -> dict[str, Any] | None:
    """확정 로드맵의 계획. 없으면(탐색 로드맵만 있으면) None."""
    return next((r["plan"] for r in store.roadmaps(student_id) if r["kind"] == "main"), None)


def my_view(student: Student, catalog: Catalog) -> dict[str, Any] | None:
    """확정 로드맵 보기 (rules.roadmap.main_view). 확정 로드맵이 없으면 None."""
    plan = main_plan(student.id)
    if plan is None:
        return None
    return roadmap.main_view(student, plan, check(student, catalog), saved_program_rows(student.id), catalog)


def refresh_shared(student: Student, catalog: Catalog, view: dict[str, Any] | None = None) -> None:
    """공개 중인 학생이면 공개 내용을 지금 로드맵으로 다시 만든다.

    로드맵을 열 때, 계획에 담거나 뺄 때, 비교과를 담거나 뺄 때, 공개 설정을 저장할 때 부른다.
    이수내역은 로그인해 있는 동안에만 있으므로, 공개 내용은 학생이 앱을 쓸 때만 새로워진다.
    """
    settings = store.share_settings(student.id)
    if not settings or not settings["public"]:
        return
    if view is None:
        plan = main_plan(student.id) or {}
        view = roadmap.main_view(student, plan, check(student, catalog), saved_program_rows(student.id), catalog)
    data = seniors.snapshot(view, student.program, bool(settings["show"].get("grades")))
    store.put_shared_data(student.id, data, student.year, student.term)
