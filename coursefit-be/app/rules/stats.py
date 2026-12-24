"""학생 통계 (시안 A12): 트랙 조합과, 학년·학기마다 많이 한 활동.

누구인지 짐작할 수 있는 작은 수는 보여주지 않는다. MIN_GROUP명이 안 되는 수는 비워서 주고(None),
화면에는 "5명 미만"으로 나온다. 전체에서 빼면 알 수 있는 자리에서는 다른 것과 합친다 (fold).
"""

import re
from collections import Counter, defaultdict
from typing import Any

from app.catalog import Catalog

MIN_GROUP = 5
TOP_ACTIVITIES, TOP_PAIRS = 4, 3
LANES = ("비교과", "자격증", "교외")
TERMS = [(year, term) for year in range(1, 5) for term in (1, 2)]
PLACEHOLDER = "비교과 프로그램"  # 로드맵 초안이 포인트를 채우려고 잡아 둔 자리. 학생이 고른 활동이 아니다

Pair = tuple[str, ...]


def shown(count: int) -> int | None:
    """보여줘도 되는 수. 한 명도 없는 것은 0으로 주고, 5명이 안 되는 것은 비워서 준다."""
    return count if count == 0 or count >= MIN_GROUP else None


def fold(counts: dict[Any, int]) -> list[tuple[Any, int]]:
    """나눈 수 가운데 작은 것을 하나로 합친다 (이름은 None). 합쳐도 작으면 그다음으로 작은 것까지 합친다.

    전체 9명에서 7명만 보이면 나머지가 2명인 것이 드러나므로, 작은 수만 가리는 것으로는 모자라다.
    합칠 것을 빼고 남는 것이 없으면 나누지 않는다 (빈 목록).
    """
    left = sorted(counts.items(), key=lambda c: -c[1])
    rest = 0
    while left and (left[-1][1] < MIN_GROUP or 0 < rest < MIN_GROUP):
        rest += left.pop()[1]
    return [*left, (None, rest)] if left and rest else left


# ---------- 세어 볼 학생 ----------
def pair_of(row: dict[str, Any]) -> Pair:
    """1트랙과 2트랙의 순서를 가리지 않는 조합. 트랙이 하나면 하나, 아직 없으면 비어 있다."""
    return tuple(sorted(t for t in (row["track1_id"], row["track2_id"]) if t))


def within(
    rows: list[dict[str, Any]],
    catalog: Catalog,
    cohort: int | None,
    college: str | None,
    division: str | None,
    unit_id: str | None = None,
) -> list[dict[str, Any]]:
    """고른 학번·단과대·학부·트랙의 학생. 1트랙과 2트랙 가운데 하나라도 들어 있으면 센다."""

    def mine(row: dict[str, Any]) -> bool:
        units = [catalog.units[t] for t in pair_of(row) if t in catalog.units]
        return (
            bool(units)
            and (cohort is None or row["cohort"] == cohort)
            and any(
                (college is None or u["college"] == college)
                and (division is None or (u["division"] or u["college"]) == division)
                and (unit_id is None or u["id"] == unit_id)
                for u in units
            )
        )

    return [row for row in rows if mine(row)]


# ---------- 트랙 조합 ----------
def pairs(rows: list[dict[str, Any]], catalog: Catalog) -> dict[str, Any]:
    """많은 조합부터. 5명이 안 되는 조합은 이름을 보이지 않고 몇 가지인지만 준다.

    전체에서 빼면 그 조합들이 모두 몇 명인지는 알 수 있지만, 어느 조합인지 몰라 누구인지는 짐작할 수 없다.
    """
    groups: dict[Pair, list[dict[str, Any]]] = defaultdict(list)
    for row in rows:
        groups[pair_of(row)].append(row)
    ordered = sorted(groups.items(), key=lambda g: (-len(g[1]), g[0]))
    big = [(pair, found) for pair, found in ordered if len(found) >= MIN_GROUP]
    return {
        "students": shown(len(rows)),
        "items": [_pair(pair, found, len(rows), catalog) for pair, found in big],
        "small": len(ordered) - len(big),
    }


def _pair(pair: Pair, found: list[dict[str, Any]], total: int, catalog: Catalog) -> dict[str, Any]:
    cohorts, first = Counter(r["cohort"] for r in found), Counter(r["track1_id"] for r in found)
    return {
        "id": "+".join(pair),
        "tracks": [catalog.unit_name(t) for t in pair],
        "count": len(found),
        "percent": round(len(found) * 100 / total),
        # 이름이 비어 있는 것은 수가 작아 합친 나머지다
        "cohorts": [{"cohort": c, "count": n} for c, n in sorted(fold(cohorts), key=lambda c: c[0] or 9999)],
        "first": [{"track": catalog.unit_name(t), "count": n} for t, n in fold(first) if t] if len(pair) > 1 else [],
    }


# ---------- 학기별 활동 ----------
def label(lane: str, name: str, activity: str | None) -> str:
    """활동을 묶을 이름. 교외 활동은 학생마다 이름이 달라 종류(공모전, 인턴십 등)로 묶는다.

    비교과는 해마다 이름 앞에 붙는 학기("2026-2", "2026학년도 동계")와 머리표("[재맞고]")를 떼고 묶는다.
    """
    if lane == "교외":
        return activity or "기타"
    if lane == "비교과":
        bare = re.sub(r"^(\s*\[[^\]]*\])+\s*", "", name)
        bare = re.sub(r"^20\d\d(학년도|년)?[-\s]*(([12]학기|[12]|동계|하계)(?=\s))?[-\s]*", "", bare).strip()
        return bare or name.strip()
    return name.strip()


# 활동 한 줄: (학생, 학년, 학기, 갈래, 이름, 교외 활동의 종류)
Row = tuple[str, int, int, str, str, str | None]
Key = tuple[str, str]  # (갈래, 묶은 이름)


def _who(rows: list[Row], students: set[str]) -> dict[Key, dict[tuple[int, int], set[str]]]:
    """활동마다, 학년·학기마다 누가 했는지. 한 학기에 같은 활동을 두 번 적어도 한 번만 센다."""
    out: dict[Key, dict[tuple[int, int], set[str]]] = defaultdict(lambda: defaultdict(set))
    for student, year, term, lane, name, activity in rows:
        if student in students and lane in LANES and (year, term) in TERMS and name != PLACEHOLDER:
            out[lane, label(lane, name, activity)][year, term].add(student)
    return out


def activities(rows: list[Row], students: set[str], lane: str | None) -> list[dict[str, Any]]:
    """학년·학기마다 많이 한 활동. 5명이 안 되는 활동은 보이지 않는다."""
    who = _who(rows, students)
    out = []
    for at in TERMS:
        counts = [(key, len(terms[at])) for key, terms in who.items() if at in terms and lane in (None, key[0])]
        top = sorted((c for c in counts if c[1] >= MIN_GROUP), key=lambda c: (-c[1], c[0]))[:TOP_ACTIVITIES]
        out.append(
            {
                "year": at[0],
                "term": at[1],
                "items": [{"lane": key[0], "name": key[1], "count": count} for key, count in top],
            }
        )
    return out


def activity(
    rows: list[Row], people: dict[str, dict[str, Any]], lane: str, name: str, catalog: Catalog
) -> dict[str, Any]:
    """활동 하나: 학년·학기마다 몇 명이 했는지와, 많이 한 트랙 조합.

    고른 학생이 5명이 안 되면 모두 비운다. 0명인 학기만 보여도 나머지 학기에 누가 했는지 짐작할 수 있다.
    """
    terms = _who(rows, set(people)).get((lane, name), {})
    few = shown(len(people)) is None
    everyone = set().union(*terms.values()) if terms else set()
    combos = Counter(pair_of(people[s]) for s in everyone)
    return {
        "lane": lane,
        "name": name,
        "terms": [
            {"year": y, "term": t, "count": None if few else shown(len(terms.get((y, t), ())))} for y, t in TERMS
        ],
        "pairs": [
            {"tracks": [catalog.unit_name(t) for t in pair], "count": count}
            for pair, count in sorted(combos.items(), key=lambda c: (-c[1], c[0]))[:TOP_PAIRS]
            if count >= MIN_GROUP
        ],
    }
