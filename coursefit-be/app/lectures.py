"""개설 강의(분반)와 시간. 종정시의 강의시간표에서 받은 값을 DB에 넣을 모양으로 바꾸고, 넣어도 되는지 검사한다.

여기의 함수는 받은 값만으로 결과가 정해진다. 학교 사이트나 DB에 가지 않는다.
받은 모양: {"semester": "2026-2", "majors": [{"code", "name", "courses": [{"kwamokcode", "bunban", …}]}]}

- 한 분반은 여러 트랙에 함께 열린다. 트랙마다 이수구분, 학년, 학점이 다를 수 있어 따로 둔다 (units).
- 처음 보는 값이 나오면 짐작하지 않는다. 그 분반을 problems에 적고 이전 값을 그대로 둔다.
- 조용히 빠지는 강의가 없게 전공마다 개수를 센다. 학교는 총 개수를 알려 주지 않아서, 받은 줄 수를 저장한 줄 수와
  비교하고(verify), DB에 있는 직전 수집과 비교한다(check).
- 빈 값도 두 가지로 본다. 학교는 값을 줬는데 저장한 값이 비었으면 우리 잘못이라 하나도 넘기지 않는다(verify).
  학교가 빈 값을 준 것은 정상일 수 있어(현장실습은 시간이 없다), 값이 있던 강의가 한꺼번에 비었을 때만 막는다(check).
"""

import math
import re
from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field
from typing import Any

from app.catalog import Catalog, norm

DAYS = "월화수목금토일"
DAY_NIGHT = ("주", "야", "합")  # 종정시 표기 그대로
METHODS = ("대면수업", "BL", "온라인100%")  # BL은 온라인과 대면을 섞은 수업
CATEGORIES = ("전필", "전선", "전기", "교필", "선필교", "일교", "일선", "MD전선", "복전선")
NO_PLACE = ("", "사이버")  # 시간 없이 오는 값
MAX_DROP = 0.10  # 분반이 이만큼 넘게 줄면 잘못 받은 것으로 본다
MAX_PROBLEMS = 0.01  # 읽지 못한 분반이 이만큼 넘으면 화면 구조가 바뀐 것으로 본다
SHRUNK = (5, 0.2)  # 한 전공의 강의가 5개 이상이면서 20% 이상 줄면 알린다. 한두 개는 평범한 폐강일 수 있다
MAX_BLANKED = 0.01  # 시간이나 교수가 있던 분반 가운데 이만큼 넘게 비면 잘못 받은 것으로 본다
MAX_LINES = 10  # 알림에 적는 줄 수

_TERM = re.compile(r"\d{4}-[12]")
_ONLINE = re.compile(r"온라인강좌\s*([\d.]+)\s*시간")
_PLACE = re.compile(r"(.*?)\s+(\S+)")
_TIME = re.compile(r"([월화수목금토일])(\d+M?)(?:~(\d+M?))?")


Row = Mapping[Any, Any]  # 분반 하나. DB에서 읽은 행이나 build가 만든 dict


class LecturesRejected(Exception):
    """받은 강의를 DB에 넣으면 안 된다. 이전 데이터를 그대로 둔다."""


@dataclass
class Lectures:
    term: str
    rows: list[dict[str, Any]] = field(default_factory=list)  # 분반마다 하나. units에 트랙별 값이 있다
    problems: dict[tuple[str, str], str] = field(default_factory=dict)  # 읽지 못한 분반 (과목코드, 분반): 이유
    majors: dict[str, str] = field(default_factory=dict)  # 받은 전공 코드: 이름
    received: dict[str, list[tuple[str, str]]] = field(default_factory=dict)  # 전공 코드: 받은 줄의 (과목코드, 분반)


def _round5(minutes: float) -> int:
    return math.floor(minutes / 5 + 0.5) * 5


def period(label: str) -> tuple[int, int]:
    """교시("4", "4M")의 시작과 끝. 0시부터 센 분이다.

    - 주간 1~9교시: 9시부터 60분씩. 앞 30분이 "4", 뒤 30분이 "4M"이다.
    - 야간 10~14교시: 18시부터 55분씩. 반쪽(27.5분)은 5분 단위로 반올림한다.
    - 14M은 22:30에 끝난다.
    2026-2학기 분반을 에브리타임 시간표와 대조해 확인한 규칙이다 (hsu-auto-scheduler). 14M은 한 건으로만 확인했다.
    """
    number, second = int(label.rstrip("M")), label.endswith("M")
    if not 1 <= number <= 14:
        raise ValueError(f"모르는 교시: {label}")
    start, length = ((8 + number) * 60, 60) if number < 10 else (18 * 60 + (number - 10) * 55, 55)
    half = length / 2
    if label == "14M":
        return _round5(start + half), 22 * 60 + 30
    return _round5(start + half * second), _round5(start + half * (1 + second))


def parse_classroom(text: str) -> tuple[float, list[dict[str, Any]]]:
    """강의실 칸을 온라인 시간과 요일별 수업 시간으로. 예: "온라인강좌 1.5시간 / 탐구관307  수4~5,목2M~3M"

    day는 월요일이 0이다.
    """
    online, times = 0.0, []
    for part in (p.strip() for p in text.split(" / ")):
        if part in NO_PLACE:
            continue
        if hit := _ONLINE.fullmatch(part):
            online = float(hit[1])
            continue
        # 장소에 공백이 있을 수 있어 마지막 덩어리를 시간으로 본다
        split = _PLACE.fullmatch(part)
        tokens = [_TIME.fullmatch(t) for t in split[2].split(",")] if split else []
        if not split or not all(tokens):
            raise ValueError(f"모르는 강의실·시간: {part}")
        place = " ".join(split[1].split())
        for token in tokens:
            assert token
            start, end = period(token[2])[0], period(token[3] or token[2])[1]
            if end <= start:
                raise ValueError(f"끝이 시작보다 빠른 시간: {token[0]}")
            times.append({"day": DAYS.index(token[1]), "start": start, "end": end, "place": place})
    return online, times


def _known(value: str, allowed: tuple[str, ...], what: str) -> str:
    if value not in allowed:
        raise ValueError(f"모르는 {what}: {value}")
    return value


def _lecture(raw: dict[str, str]) -> dict[str, Any]:
    online, times = parse_classroom(raw["classroom"])
    name = " ".join(raw["kwamokname"].split())
    if not name:
        raise ValueError("과목명이 없음")
    plan = raw["plan"].strip()
    return {
        "code": raw["kwamokcode"],
        "section": raw["bunban"],
        "name": name,
        "day_night": _known(raw["juya"], DAY_NIGHT, "주야"),
        "method": _known(raw["kwamok_gubun"], METHODS, "수업 방식"),
        "professor": " ".join(raw["prof"].split()),
        "online_hours": online,
        "times": times,
        "grade_limit": int(raw["haknean_limit"]) if raw["haknean_limit"] else None,
        "plan_code": plan if plan.lower() not in ("", "x") else None,
        "remark": raw["bigo"].strip() or None,
        "summer": "상상더학기" in name,  # 여름방학에 듣는 분반이 2학기 목록에 섞여 있다
        "raw": raw,
        "units": [],
    }


def _unit(major: dict[str, Any], unit_id: str | None, raw: dict[str, str]) -> dict[str, Any]:
    return {
        "major_code": major["code"],
        "major_name": major["name"],
        "unit_id": unit_id,
        "category": _known(raw["isugubun"], CATEGORIES, "이수구분"),
        "grade": 0 if raw["haknean"] == "전학년" else int(raw["haknean"]),  # 0은 전학년
        "credits": float(raw["hakjum"]),
    }


def build(data: dict[str, Any], catalog: Catalog) -> Lectures:
    """받은 값을 분반 하나에 한 줄로 모은다. 읽지 못한 분반은 빼고 problems에 적는다."""
    if not _TERM.fullmatch(data["semester"]):
        raise LecturesRejected(f"정규 학기가 아닙니다: {data['semester']}")
    unit_ids = {norm(u["name"]): u["id"] for u in catalog.units.values()}
    out = Lectures(data["semester"])
    found: dict[tuple[str, str], dict[str, Any]] = {}
    seen: set[tuple[str, ...]] = set()
    for major in data["majors"]:
        out.majors[major["code"]] = major["name"]
        received = out.received.setdefault(major["code"], [])
        for course in major["courses"]:
            raw = {k: str(v or "").strip() for k, v in course.items()}
            if (line := (major["code"], *raw.values())) in seen:
                continue  # 모든 값이 똑같은 줄이 또 왔다. 하나로 센다
            seen.add(line)
            key = (raw["kwamokcode"], raw["bunban"])
            received.append(key)
            try:
                if not all(key):
                    raise ValueError("과목코드나 분반이 없어요")
                if key not in found:
                    found[key] = _lecture(raw)
                units = found[key]["units"]
                if all(u["major_code"] != major["code"] for u in units):
                    units.append(_unit(major, unit_ids.get(norm(major["name"])), raw))
            except (ValueError, KeyError) as error:
                out.problems[key] = str(error)
    out.rows = [row for key, row in found.items() if key not in out.problems]
    return out


def _list(lines: list[str]) -> str:
    more = [f"- 외 {len(lines) - MAX_LINES}개"] if len(lines) > MAX_LINES else []
    return "\n".join([*lines[:MAX_LINES], *more])


def has_time(row: Row) -> bool:
    return bool(row["times"] or row["online_hours"])


def _blanked(row: Row) -> list[str]:
    """학교는 값을 줬는데 저장한 값이 빈 칸의 이름."""
    raw = row["raw"]
    place = [part for part in raw["classroom"].split(" / ") if part.strip() not in NO_PLACE]
    plan = raw["plan"] if raw["plan"].lower() != "x" else ""
    pairs = {
        "과목명": (raw["kwamokname"], row["name"]),
        "교수": (raw["prof"], row["professor"]),
        "시간": (place, has_time(row)),
        "학년 제한": (raw["haknean_limit"], row["grade_limit"] is not None),
        "강의계획서": (plan, row["plan_code"]),
        "비고": (raw["bigo"], row["remark"]),
    }
    return [name for name, (given, ours) in pairs.items() if given and not ours]


def check(new: Lectures, old: Sequence[Row], majors: dict[str, tuple[str, int]], confirmed: bool = False) -> list[str]:
    """넣어도 되는지 본다. 안 되면 LecturesRejected. 돌려주는 값: 강의가 많이 줄어든 전공 (넣되 알릴 것).

    old는 DB에 있는 그 학기의 분반, majors는 전공 코드마다 (이름, 강의 수)다.
    학기를 처음 넣을 때는 둘 다 비어 있어 비교하지 못한다.
    confirmed는 정말로 줄어든 것을 사람이 확인했다는 뜻이다. 직전 수집과 비교해 막는 것만 건너뛴다.
    """
    total = len(new.rows) + len(new.problems)
    if not new.rows:
        raise LecturesRejected("받은 강의가 없습니다.")
    if len(new.problems) > total * MAX_PROBLEMS:
        (code, section), reason = next(iter(new.problems.items()))
        raise LecturesRejected(
            f"분반 {total}개 중 {len(new.problems)}개를 읽지 못했습니다. 예: {code} {section}분반, {reason}"
        )
    now = {code: len(keys) for code, keys in new.received.items()}
    if not confirmed:
        empty = [f"- {name}: {count}개 → 0개" for code, (name, count) in majors.items() if not now.get(code)]
        if empty:
            raise LecturesRejected("강의가 있던 전공이 비었습니다.\n" + _list(empty))
        if total < len(old) * (1 - MAX_DROP):
            raise LecturesRejected(f"분반이 {len(old)}개에서 {total}개로 줄었습니다.")
        rows = {(row["code"], row["section"]): row for row in new.rows}
        pairs = [(row, rows[key]) for row in old if (key := (row["code"], row["section"])) in rows]
        for what, filled in (("시간이", has_time), ("교수가", lambda row: bool(row["professor"]))):
            had = [(was, now_) for was, now_ in pairs if filled(was)]
            lost = [f"- {now_['name']} {now_['section']}분반" for _, now_ in had if not filled(now_)]
            if len(lost) > len(had) * MAX_BLANKED:
                raise LecturesRejected(f"{what} 있던 분반 {len(had)}개 중 {len(lost)}개가 비었습니다.\n" + _list(lost))
    shrunk = []
    for code, (name, count) in majors.items():
        gone = count - now.get(code, 0)
        if gone >= SHRUNK[0] and gone >= count * SHRUNK[1]:
            shrunk.append(f"- {name}: {count}개 → {now.get(code, 0)}개 ({gone}개 줄어듦)")
    return shrunk


def verify(new: Lectures, saved: dict[str, int], rows: Sequence[Row]) -> None:
    """받은 것이 빠짐없이 저장됐는지 본다. 하나라도 안 맞으면 LecturesRejected.

    saved는 전공마다 저장한 줄 수, rows는 저장한 분반을 DB에서 다시 읽은 것이다.
    """
    wrong = []
    for code, keys in new.received.items():
        unread = sum(key in new.problems for key in keys)
        lost = len(keys) - saved.get(code, 0) - unread
        if lost:
            wrong.append(
                f"- {new.majors[code]}: 받음 {len(keys)} / 저장 {saved.get(code, 0)} / 못 읽음 {unread} → {lost}개 차이"
            )
    if wrong:
        raise LecturesRejected("받은 개수와 저장한 개수가 다릅니다.\n" + _list(wrong))
    for row in rows:
        if blank := _blanked(row):
            wrong.append(f"- {row['code']} {row['section']}분반: {', '.join(blank)}")
    if wrong:
        raise LecturesRejected(f"학교가 준 값이 저장할 때 비었습니다. (분반 {len(wrong)}개)\n" + _list(wrong))
