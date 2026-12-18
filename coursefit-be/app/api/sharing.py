"""로드맵 화면과 선배 로드맵이 함께 쓰는 조각: 내 로드맵을 읽어 보기를 만들고, 공개 중이면 공개 내용을 다시 만든다."""

from typing import Any

from app.catalog import Catalog
from app.models import Student
from app.rules import micro_degree, roadmap, roadmaps, seniors
from app.rules.graduation import check
from app.store import store


def saved_program_rows(student_id: str) -> list[dict[str, Any]]:
    saved = store.saved_programs(student_id)
    return [p for p in store.programs() if p["id"] in saved]


def roadmap_row(student_id: str, roadmap_id: int | None = None) -> dict[str, Any] | None:
    """확정 로드맵 하나. 번호를 안 주면 대표 로드맵이다. 없으면(탐색 로드맵만 있으면) None."""
    rows = store.my_roadmaps(student_id)
    if roadmap_id is None:
        return next((r for r in rows if r["kind"] == "main"), None)
    return next((r for r in rows if r["id"] == roadmap_id), None)


def planned(student: Student, catalog: Catalog, row: dict[str, Any] | None = None) -> Student:
    """로드맵에 맞춘 학생: 로드맵의 트랙과 지난 활동을 붙인다. 로드맵을 안 주면 대표 로드맵이다."""
    row = row or roadmap_row(student.id)
    return roadmaps.as_planned(student, row, store.past_activities(student.id), catalog)


def view_of(student: Student, catalog: Catalog, row: dict[str, Any]) -> dict[str, Any]:
    """로드맵 하나의 보기 (rules.roadmap.main_view). student는 planned로 그 로드맵에 맞춘 학생이다."""
    md_names = micro_degree.names(catalog, row.get("md"))
    return roadmap.main_view(
        student, row["plan"], check(student, catalog), saved_program_rows(student.id), catalog, md_names
    )


def my_view(student: Student, catalog: Catalog) -> dict[str, Any] | None:
    """대표 로드맵 보기. 확정 로드맵이 없으면 None."""
    row = roadmap_row(student.id)
    return view_of(planned(student, catalog, row), catalog, row) if row else None


def roadmap_list(student: Student, catalog: Catalog) -> list[dict[str, Any]]:
    """내 로드맵 목록 (시안 3c-1). student는 트랙을 바꾸지 않은 본래의 학생이다."""
    return [roadmaps.brief(planned(student, catalog, row), row, catalog) for row in store.my_roadmaps(student.id)]


def refresh_shared(student: Student, catalog: Catalog) -> None:
    """공개 중인 학생이면 공개 내용을 지금 대표 로드맵으로 다시 만든다.

    로드맵을 열 때, 계획에 담거나 뺄 때, 비교과를 담거나 뺄 때, 대표를 바꿀 때, 공개 설정을 저장할 때 부른다.
    이수내역은 로그인해 있는 동안에만 있으므로, 공개 내용은 학생이 앱을 쓸 때만 새로워진다.
    """
    settings = store.share_settings(student.id)
    if not settings or not settings["public"]:
        return
    row = roadmap_row(student.id) or {"plan": {}}
    mine = planned(student, catalog)
    view = view_of(mine, catalog, row)
    data = seniors.snapshot(view, mine.program, bool(settings["show"].get("grades")))
    store.put_shared_data(student.id, data, student.year, student.term)
