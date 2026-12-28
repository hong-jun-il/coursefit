"""데모 로그인: 종정시 계정 없이 가상 학생으로 둘러본다. DEMO_LOGIN=on일 때만 열린다.

가상 학생은 data/demo/students.json에 있다. 실제 학생 정보가 아니다.
여러 사람이 같은 데모를 눌러도 서로의 로드맵이나 답을 덮어쓰지 않도록, 누를 때마다 새 학번("demo"로 시작)을 준다.
누구나 계정 없이 들어오므로, 데모 학생이 남긴 글과 로드맵은 데모 학생에게만 보인다 (visible).
오래된 데모 학생은 새 데모 학생이 들어올 때 지운다 (app/withdraw.py의 remove_old_demos).

- first: 1학년을 마치고 2학년이 될 컴퓨터공학부 학생. 들은 과목으로 트랙을 추천받는다.
- third: 3학년 2학기 컴퓨터공학부 재학생. 트랙이 확정돼 있다.
- freshman_social: 사회과학부 새내기. 하고 싶은 일이나 흥미 탐색으로 트랙을 찾는다.
- freshman_open: 상상력인재학부 새내기. 1트랙을 학교 전체 학부에서 고른다.
- freshman_major: 트랙이 없는 전공(동양화전공)의 새내기. 제2전공을 할지부터 정한다.
- first_design: 1학년을 마친 ICT디자인학부 학생.
- third_social: 3학년 2학기 사회과학부 재학생. 2트랙이 다른 단과대(디자인대학)의 트랙이다.

first, third 밖의 학생은 scripts/build_demo_students.py가 학교 편성표에서 만든다.

어느 데모든 온보딩 처음부터 시작한다 (마친 상태로 만들지 않는다).
"""

import json
import secrets
from datetime import timedelta
from functools import cache
from pathlib import Path
from typing import Literal

from sqlalchemy import ColumnElement, true

from app import config
from app.models import Student

Persona = Literal[
    "first", "third", "freshman_social", "freshman_open", "freshman_major", "first_design", "third_social"
]
FILE = Path(__file__).resolve().parent.parent / "data" / "demo" / "students.json"
PREFIX = "demo"
# 누르는 만큼 생기므로 그대로 두면 세션을 두는 Redis(운영은 96MB)가 차서 아무도 로그인하지 못한다
KEEP = 500  # 최근에 들어온 이만큼만 둔다. 세션 하나가 큰 것은 8KB라 모두 4MB쯤이다
KEEP_FOR = timedelta(days=7)
SWEEP = 20  # 한 번에 지우는 수. 많이 밀려 있어도 서버를 오래 붙잡지 않는다


def enabled() -> bool:
    """데모 로그인을 받을지. DEMO_LOGIN=on일 때만 받는다."""
    return config.demo_login_enabled()


def keep() -> int:
    """남겨 둘 데모 학생 수. DEMO_KEEP 환경 변수가 없으면 기본값(KEEP)을 쓴다."""
    return config.demo_keep(KEEP)


@cache
def _personas() -> dict[str, dict]:
    personas: dict[str, dict] = json.loads(FILE.read_text())["personas"]
    return personas


def is_demo(student_id: str) -> bool:
    return student_id.startswith(PREFIX)


def visible(author: ColumnElement[str], viewer: str) -> ColumnElement[bool]:
    """author가 남긴 것을 viewer에게 보여줄지 (쿼리의 조건). 데모 학생이 남긴 것은 데모 학생에게만 보인다."""
    return true() if is_demo(viewer) else ~author.startswith(PREFIX)


def new_student(persona: Persona) -> Student:
    """그 데모의 가상 학생을 새 학번으로 만든다. 학번은 실제 학번과 겹치지 않게 글자로 시작한다."""
    return Student.model_validate({**_personas()[persona], "id": PREFIX + secrets.token_hex(6)})
