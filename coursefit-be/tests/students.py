"""테스트용 가상 학생. 실제 학생 정보가 아니고, scripts/build_test_students.py가 만든다.

앱의 데모 학생(data/demo/students.json)과는 따로다. 테스트는 종정시에 가지 않고 여기서 세션을 직접 만든다.
"""

import json
from pathlib import Path

from app.api import deps
from app.models import Student
from app.store import store

FILE = Path(__file__).parent / "fixtures" / "students.json"


def load() -> dict[str, Student]:
    return {s["id"]: Student.model_validate(s) for s in json.loads(FILE.read_text())["students"]}


def sign_in(student_no: str) -> dict[str, str]:
    """가상 학생이 로그인한 상태를 만들고, 요청에 붙일 헤더를 돌려준다."""
    student = load()[student_no]
    store.upsert_student(student)
    return {"X-Student-Id": deps.sessions.create(student)}
