"""학생 쪽 상태 저장소. 지금은 목데이터를 메모리에 올려 쓰고, 서버를 다시 켜면 처음 상태로 돌아간다.

DB를 붙일 때는 이 파일의 함수만 바꾸면 된다.
"""

import json
from datetime import UTC, datetime

from app.catalog import DATA, get_catalog
from app.models import Onboarding, Student
from app.rules.flow import decide_branch


class Store:
    def __init__(self) -> None:
        self.reset()

    def reset(self, student_id: str | None = None) -> None:
        raw = json.loads((DATA / "mock" / "students.json").read_text())["students"]
        fresh = {s["id"]: Student.model_validate(s) for s in raw}
        if student_id is None:
            self.students: dict[str, Student] = fresh
            self.onboarding: dict[str, Onboarding] = {}
            self.roadmaps: dict[str, list[dict]] = {}
        else:
            self.students[student_id] = fresh[student_id]
            self.onboarding.pop(student_id, None)
            self.roadmaps.pop(student_id, None)

    def get_onboarding(self, student: Student) -> Onboarding:
        if student.id not in self.onboarding:
            self.onboarding[student.id] = Onboarding(branch=decide_branch(student, get_catalog()))
        return self.onboarding[student.id]

    def complete(self, student: Student, roadmaps: list[dict]) -> None:
        self.roadmaps[student.id] = roadmaps
        self.get_onboarding(student).completed_at = datetime.now(UTC).isoformat(timespec="seconds")


store = Store()
