"""데모 로그인: 종정시 계정 없이 가상 학생으로 둘러본다. DEMO_LOGIN=on일 때만 열린다.

가상 학생은 data/demo/students.json에 있다. 실제 학생 정보가 아니다.
여러 사람이 같은 데모를 눌러도 서로의 로드맵이나 답을 덮어쓰지 않도록, 누를 때마다 새 학번("demo"로 시작)을 준다.

- first: 1학년을 마치고 2학년이 될 학생. 트랙이 없어 흥미 탐색 → 트랙 고르기로 이어진다.
- third: 3학년 2학기 재학생. 트랙이 확정돼 있다.

어느 데모든 온보딩 처음부터 시작한다 (마친 상태로 만들지 않는다).
"""

import json
import os
import secrets
from functools import cache
from pathlib import Path
from typing import Literal

from app.models import Student

Persona = Literal["first", "third"]
FILE = Path(__file__).resolve().parent.parent / "data" / "demo" / "students.json"
PREFIX = "demo"


def enabled() -> bool:
    """데모 로그인을 받을지. DEMO_LOGIN=on일 때만 받는다."""
    return os.environ.get("DEMO_LOGIN", "").lower() in ("1", "on", "true", "yes")


@cache
def _personas() -> dict[str, dict]:
    personas: dict[str, dict] = json.loads(FILE.read_text())["personas"]
    return personas


def is_demo(student_id: str) -> bool:
    return student_id.startswith(PREFIX)


def new_student(persona: Persona) -> Student:
    """그 데모의 가상 학생을 새 학번으로 만든다. 학번은 실제 학번과 겹치지 않게 글자로 시작한다."""
    return Student.model_validate({**_personas()[persona], "id": PREFIX + secrets.token_hex(6)})
