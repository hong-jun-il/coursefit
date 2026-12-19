"""시간표 (시안 5a 내 시간표, 5e 강의 찾기, 5f 분반 고르기). 받은 값만으로 결과가 정해진다.

강의는 과목으로 묶고 분반을 고른다. 한 과목은 시간표에 분반 하나만 둔다.
내 과정과 주야가 다른 분반(주간 학생의 야간 분반, 야간 학생의 주간 분반)은 표시만 하고 담을 수 있다.
장바구니 때는 주·야 교차 신청이 안 되고 전체 수강신청 날 오후부터 되기 때문에, 담기 전에 화면이 한 번 물어본다
(2026-1 수강신청 안내, 2026-2 장바구니 매뉴얼). 자동으로 고를 때(로드맵에서 불러오기, 추천)는 그런 분반을 건너뛴다.
"""

from collections.abc import Iterable, Sequence
from typing import Any

# 강의 찾기의 "구분" 필터. 종정시의 이수구분을 다섯 갈래로 묶는다
GROUPS = {
    "전필": "전공필수",
    "전선": "전공선택",
    "MD전선": "전공선택",
    "복전선": "전공선택",
    "전기": "전공기초",
    "교필": "교양",
    "선필교": "교양",
    "일교": "교양",
    "일선": "일반선택",
}
# 강의 찾기의 "트랙" 필터 끝에 두는 교양 묶음. 종정시의 전공 목록 이름 그대로다
LIBERAL = ("교양필수", "선택필수교양", "일반교양")
# 우리 편성표에 없는 전공(옛 학과, 연계전공 등)을 묶는 이름
OTHER_MAJORS = "그 밖의 전공"


def group_order(group: str | None) -> tuple[int, str]:
    """트랙 필터에서 묶음의 순서: 교양, 단과대(가나다순), 그 밖의 전공."""
    if group == "교양":
        return (0, "")
    if group == OTHER_MAJORS:
        return (2, "")
    return (1, group or "")


def term_label(term: str) -> str:
    """ "2026-2" → "2026년 2학기"."""
    year, half = term.split("-")
    return f"{year}년 {half}학기"


def overlaps(a: Iterable[dict[str, Any]], b: Iterable[dict[str, Any]]) -> bool:
    """두 시간 목록이 한 번이라도 겹치는지."""
    return any(x["day"] == y["day"] and x["start"] < y["end"] and y["start"] < x["end"] for x in a for y in b)


def clash(section: dict[str, Any], others: Iterable[dict[str, Any]]) -> dict[str, Any] | None:
    """others 가운데 section과 시간이 겹치는 첫 강의. 없으면 None."""
    return next((other for other in others if overlaps(section["times"], other["times"])), None)


def crossed(section: dict[str, Any], day_night: str) -> str | None:
    """내 과정과 주야가 다른 분반이면 그 분반의 과정("야간" | "주간"). 주야 구분이 "합"인 분반은 누구나 듣는다."""
    if day_night == "야간":
        return "주간" if section["day_night"] == "주" else None
    return "야간" if section["day_night"] == "야" else None


def night_locked(section: dict[str, Any], day_night: str) -> bool:
    """자동으로 고를 때 건너뛸 분반인지: 내 과정과 주야가 다른 분반."""
    return crossed(section, day_night) is not None


def unit_for(units: Sequence[dict[str, Any]], tracks: Sequence[str | None]) -> dict[str, Any]:
    """과목의 이수구분·학년·학점을 보여줄 트랙. 내 트랙이 있으면 그것, 아니면 첫 번째다."""
    for track in tracks:
        for unit in units:
            if track and unit["unit_id"] == track:
                return unit
    return units[0]


def pick_section(
    sections: Sequence[dict[str, Any]], taken: Sequence[dict[str, Any]], day_night: str
) -> dict[str, Any] | None:
    """로드맵에서 불러올 때 고를 분반: 주야가 내 과정과 맞고, 이미 담은 강의와 겹치지 않는 첫 분반."""
    busy = [t for s in taken for t in s["times"]]
    for section in sections:
        if not night_locked(section, day_night) and not overlaps(section["times"], busy):
            return section
    return None


def with_gwa(word: str) -> str:
    """ "자료구조와", "알고리즘과". 한글로 끝나지 않으면 "와"를 붙인다."""
    last = word.rstrip()[-1:] or " "
    final = "가" <= last <= "힣" and (ord(last) - ord("가")) % 28 != 0
    return f"{word}{'과' if final else '와'}"
