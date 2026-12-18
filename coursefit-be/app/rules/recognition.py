"""학점 인정 (시안 3f, 3i): 학점 인정 과정(글로벌리더·산학협력·창업실습·진로탐색)과 K-MOOC를 학기에 담는다.

기준은 학교 학사제도 안내에서 옮긴 `data/catalog/credit_recognition.json`에 있다.

- 과정은 한 학기에 과정별 범위(예: 산학협력 3~15학점) 안에서, 재학 중 과정별 최대 학점까지 인정받는다.
  한 학기 범위는 그 학기에 담은 같은 과정의 학점을 더해 따진다.
- K-MOOC는 강좌를 골라 담고, 학점은 강좌의 시간으로 정해진다(`kmooc_credits`). 재학 중 3학점까지이고,
  한성대가 만든 강좌는 3학점을 더 인정한다. 한성대 강좌는 더 인정하는 몫부터 채우고, 넘치면 앞의 3학점에서 센다.
- 재학 중 학점은 이 로드맵에 담은 것만 센다. 이미 인정받은 학점은 종정시에서 따로 읽지 않는다.
- 졸업요건 판정에는 넣지 않는다 (어느 이수구분으로 인정되는지 확인하지 못했다). 학기의 최대 학점에도 넣지 않는다.
- 현장실습처럼 학기 전체를 쓰는 과정과 과목을 한 학기에 함께 담아도 막지 않는다 (학교 기준을 확인하지 못했다).
"""

import copy
from typing import Any

from app.catalog import Catalog
from app.models import Student
from app.rules.plan_edit import _plan_term, term_state
from app.rules.roadmap import RECOGNITION


def _groups(catalog: Catalog) -> dict[str, dict[str, Any]]:
    """과정의 기준을 id로."""
    return {g["id"]: g for g in catalog.recognition["courses"]["groups"]}


def _entries(plan: dict[str, Any]) -> list[tuple[int, int, int, dict[str, Any]]]:
    """계획에 담긴 학점 인정 항목: (학년, 학기, 그 학기 안의 순번, 항목)."""
    return [
        (t["year"], t["term"], index, item)
        for t in plan.get("terms", [])
        for index, item in enumerate(t["items"])
        if item["lane"] == RECOGNITION
    ]


def _used(plan: dict[str, Any], group: str, skip: tuple[int, int, int] | None = None) -> int:
    """재학 중에 그 과정으로 담은 학점. skip은 고치고 있는 항목이라 빼고 센다."""
    return sum(item["credits"] for y, t, i, item in _entries(plan) if item["group"] == group and (y, t, i) != skip)


def _in_term(plan: dict[str, Any], year: int, term: int, group: str, skip: int | None = None) -> int:
    """그 학기에 그 과정으로 담은 학점."""
    return sum(
        item["credits"]
        for y, t, i, item in _entries(plan)
        if (y, t) == (year, term) and item["group"] == group and i != skip
    )


def options(catalog: Catalog, plan: dict[str, Any], year: int, term: int) -> dict[str, Any]:
    """학점 인정 탭: 과정마다 프로그램과 이 학기에 담았는지, 고를 수 있는 학점의 범위. 온라인 강좌는 한도와 쓴 학점.

    프로그램의 others는 그 항목 말고 재학 중에 그 과정으로 담은 학점, max는 이 학기에 고를 수 있는 가장 큰 학점이다.
    """
    entries = _entries(plan)
    groups = []
    for g in catalog.recognition["courses"]["groups"]:
        programs = []
        for p in g["programs"]:
            mine = next(
                ((i, item) for y, t, i, item in entries if (y, t) == (year, term) and item.get("program") == p["id"]),
                None,
            )
            skip = (year, term, mine[0]) if mine else None
            others = _used(plan, g["id"], skip)
            in_term = _in_term(plan, year, term, g["id"], mine[0] if mine else None)
            programs.append(
                {
                    "id": p["id"],
                    "name": p["name"],
                    "dept": p["dept"],
                    "state": "added" if mine else "open",
                    "credits": mine[1]["credits"] if mine else None,
                    "plan_index": mine[0] if mine else None,
                    "others": others,
                    "max": max(0, min(g["term_max"] - in_term, g["total_max"] - others)),
                }
            )
        groups.append(
            {
                "id": g["id"],
                "name": g["name"],
                "term_min": g["term_min"],
                "term_max": g["term_max"],
                "total_max": g["total_max"],
                "programs": programs,
            }
        )
    return {
        "groups": groups,
        "online": [
            {"id": g["id"], "name": g["name"], "limits": limits(g, *_kmooc_used(plan, g["id"]))}
            for g in catalog.recognition["online"]["groups"]
        ],
    }


def kmooc_credits(catalog: Catalog, course: dict[str, Any]) -> int:
    """강좌의 학습인정시간과 총 동영상 시간으로 정해지는 학점. 기준에 못 미치거나 이수증이 없으면 0."""
    if not course["certificate"]:
        return 0
    for step in catalog.recognition["online"]["groups"][0]["credits"]:
        if course["playtime"] >= step["hours"] * 3600 and course["video"] >= step["video_minutes"] * 60:
            return int(step["credits"])
    return 0


def is_own(catalog: Catalog, course: dict[str, Any]) -> bool:
    """한성대가 만든 강좌인지."""
    return bool(course["org"] == catalog.recognition["online"]["groups"][0]["own"]["org"])


def _kmooc_used(plan: dict[str, Any], group: str) -> tuple[int, int]:
    """담아 둔 K-MOOC 학점: (다른 기관의 강좌, 한성대 강좌)."""
    items = [item for _, _, _, item in _entries(plan) if item["group"] == group]
    own = sum(i["credits"] for i in items if i.get("own"))
    return sum(i["credits"] for i in items) - own, own


def limits(spec: dict[str, Any], other: int, own: int) -> list[dict[str, Any]]:
    """한도 두 줄: K-MOOC 전체에 주는 3학점과, 한성대 강좌에 더 주는 3학점. used가 max를 넘으면 담을 수 없다."""
    extra = spec["own"]["extra_max"]
    return [
        {"name": spec["name"], "used": other + max(0, own - extra), "max": spec["total_max"]},
        {"name": spec["own"]["name"], "used": min(own, extra), "max": extra},
    ]


def kmooc_options(
    catalog: Catalog, plan: dict[str, Any], year: int, term: int, courses: list[dict[str, Any]]
) -> list[dict[str, Any]]:
    """고를 강좌의 줄. 학점이 나오지 않는 강좌는 뺀다. 이 학기나 다른 학기에 담아 두었으면 그렇게 표시한다."""
    placed = {item["course"]: (y, t, index) for y, t, index, item in _entries(plan) if item.get("course")}
    out = []
    for c in courses:
        credits = kmooc_credits(catalog, c)
        if not credits:
            continue
        row: dict[str, Any] = {
            "id": c["id"],
            "name": c["name"],
            "org": c["org_name"],
            "credits": credits,
            "state": "open",
        }
        at = placed.get(c["id"])
        if at and at[:2] == (year, term):
            row.update(state="added", plan_index=at[2])
        elif at:
            row.update(state="elsewhere", planned_term={"year": at[0], "term": at[1]})
        out.append(row)
    return out


def put_kmooc(
    student: Student, plan: dict[str, Any], catalog: Catalog, year: int, term: int, course: dict[str, Any]
) -> tuple[dict[str, Any], int]:
    """학기에 K-MOOC 강좌를 담은 새 계획과 그 항목의 순번을 돌려준다. 담을 수 없으면 ValueError."""
    if term_state(student, year, term) != "planned":
        raise ValueError("앞으로의 학기에만 담을 수 있어요.")
    spec = catalog.recognition["online"]["groups"][0]
    credits = kmooc_credits(catalog, course)
    if not credits:
        raise ValueError("학점을 인정받을 수 없는 강좌예요.")
    if any(item.get("course") == course["id"] for _, _, _, item in _entries(plan)):
        raise ValueError("이미 담았어요.")
    own = is_own(catalog, course)
    others, mine = _kmooc_used(plan, spec["id"])
    rows = limits(spec, others + (0 if own else credits), mine + (credits if own else 0))
    if any(r["used"] > r["max"] for r in rows):
        top = spec["total_max"] + (spec["own"]["extra_max"] if own else 0)
        raise ValueError(f"재학 중 {top}학점까지 인정받아요.")
    plan = copy.deepcopy(plan)
    target = _plan_term(plan, student, year, term)
    target["items"].append(
        {
            "lane": RECOGNITION,
            "group": spec["id"],
            "group_name": spec["name"],
            "name": course["name"],
            "course": course["id"],
            "own": own,
            "credits": credits,
            "added": True,
        }
    )
    return plan, len(target["items"]) - 1


def put(
    student: Student,
    plan: dict[str, Any],
    catalog: Catalog,
    year: int,
    term: int,
    group: str,
    credits: int,
    program: str,
    index: int | None = None,
) -> tuple[dict[str, Any], int]:
    """학기에 학점 인정 과정을 담거나(index 없음), 담은 항목의 학점을 고친 새 계획과 그 항목의 순번을 돌려준다.

    program은 과정의 프로그램 id다. 담을 수 없으면 ValueError.
    """
    if term_state(student, year, term) != "planned":
        raise ValueError("앞으로의 학기에만 담을 수 있어요.")
    spec = _groups(catalog).get(group)
    if spec is None:
        raise ValueError("담을 수 없는 종류예요.")
    plan = copy.deepcopy(plan)
    target = _plan_term(plan, student, year, term)
    if index is not None:
        if not 0 <= index < len(target["items"]) or target["items"][index].get("group") != group:
            raise ValueError("그 항목을 찾지 못했어요. 화면을 새로 고쳐 주세요.")
    skip = (year, term, index) if index is not None else None

    found = next((p for p in spec["programs"] if p["id"] == program), None)
    if found is None:
        raise ValueError("담을 수 없는 과정이에요.")
    if index is None and any(i.get("program") == found["id"] for i in target["items"]):
        raise ValueError("이미 담았어요.")
    in_term = _in_term(plan, year, term, group, index)
    if not spec["term_min"] <= credits or in_term + credits > spec["term_max"]:
        raise ValueError(f"한 학기에 {spec['term_min']}~{spec['term_max']}학점을 인정받아요.")
    item: dict[str, Any] = {"name": found["name"], "program": found["id"]}
    if _used(plan, group, skip) + credits > spec["total_max"]:
        raise ValueError(f"재학 중 {spec['total_max']}학점까지 인정받아요.")

    item.update(lane=RECOGNITION, group=group, group_name=spec["name"], credits=credits, added=True)
    if index is None:
        target["items"].append(item)
        return plan, len(target["items"]) - 1
    target["items"][index] = item
    return plan, index
