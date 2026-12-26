"""교양필수: 정해진 과목 자리를 모두 채웠는지 본다.

19~23학번은 네 자리마다 한 과목을 들어야 한다. 같은 자리에서 두 과목을 들으면 학점은 차도 다른 자리가 빈다.
"""

import re
from collections.abc import Iterable, Sequence
from typing import Any

from app.catalog import norm
from app.models import TakenCourse

SEAT = "교양필수"  # 과목을 정하지 않고 학점 자리만 잡아 둔 계획 항목의 이름
SMALLEST = 2  # 교양필수에서 가장 작은 과목의 학점


def _key(name: str) -> str:
    return re.sub(r"[/()]", "", norm(name))


def same(name: str, basic: str) -> bool:
    """들은 과목이 기준의 그 과목인지.

    종합정보시스템은 "독해·작문"을 "독해/작문 Ⅱ"처럼 적는다. 사고와 표현은 뒤에 "(읽기와 쓰기)"가 붙기도 한다.
    """
    return _key(name).startswith(_key(basic))


def _fills(name: str, slot: dict[str, Any]) -> bool:
    return any(same(name, basic) for basic in (slot["name"], *slot.get("others", [])))


def missing(slots: Sequence[dict[str, Any]], courses: Iterable[TakenCourse]) -> list[dict[str, Any]]:
    """아직 비어 있는 자리. courses는 교양필수로 인정된 과목이다.

    어느 자리인지 이름으로 알 수 없는 과목은 빈자리 하나를 채운 것으로 본다. 과목을 정하지 않은 계획("교양필수")은
    그 학점으로 들을 수 있는 과목 수만큼 채운다.
    """
    courses = list(courses)
    left = [slot for slot in slots if not any(_fills(c.name, slot) for c in courses)]
    seats = sum(c.credits for c in courses if c.name == SEAT)
    others = sum(1 for c in courses if c.name != SEAT and not any(_fills(c.name, slot) for slot in slots))
    return left[int(seats // SMALLEST) + others :]
