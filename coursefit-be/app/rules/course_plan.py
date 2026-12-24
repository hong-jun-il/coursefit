"""관리자가 학년·학기마다 놓는 추천 과목 (시안 A2). 과목은 학교의 편성표에 있는 것만 놓는다."""

from collections.abc import Callable
from typing import Any

from app.catalog import CATEGORY_KO, Catalog, first_opens, ipp_only, norm
from app.rules.standards import plan_key

TAG = {"moved": "학기 바뀜", "closed": "폐강"}


Opened = dict[int, set[str]]  # 1학기와 2학기마다 가장 최근에 열린 과목
Years = dict[int, int]  # 그 강의가 열린 해


def _tagger(rows: list[dict[str, Any]], opened: Opened, years: Years) -> Callable[[dict[str, Any], int], str | None]:
    """편성표의 과목을 그 학기에 놓으면 붙을 표시. 아직 열릴 때가 되지 않은 과목에는 "폐강"을 달지 않는다.

    - 새 교육과정의 과목은 그 첫 학번이 그 학년이 될 때 처음 열린다.
    - 새로 생긴 학과는 위 학년에 아직 학생이 없다. 열린 과목이 있는 가장 높은 학년까지만 본다.
    """
    seen = set().union(*opened.values()) if opened else set()
    reached = max((r["year"] for r in rows if {r["code"], norm(r["name"])} & seen), default=None)

    def find(r: dict[str, Any], half: int) -> str | None:
        if first_opens(r) > years.get(half, 0) or (reached is not None and r["year"] > reached):
            return None
        return tag({"code": r["code"], "name": r["name"], "term": half}, opened)

    return find


def courses(unit_id: str, catalog: Catalog, opened: Opened, years: Years) -> list[dict[str, Any]]:
    """그 트랙의 편성표. 두 학기에 올라 있는 과목은 앞의 것만 남긴다. tags는 1학기나 2학기에 놓으면 붙을 표시다."""
    out, rows = [], catalog.unit_courses(unit_id)
    find = _tagger(rows, opened, years)
    for r in rows:
        course = {"code": r["code"], "name": r["name"], "year": r["year"], "term": r["semester"]}
        tags = [find(r, half) for half in (1, 2)]
        out.append({**course, "category": CATEGORY_KO[r["category"]], "credits": r["credits"] or 0, "tags": tags})
    return out


def by_curriculum(
    unit_id: str, cohort: int, catalog: Catalog, opened: Opened | None = None, years: Years | None = None
) -> list[dict[str, Any]]:
    """편성표대로 채운 것: 전공기초와 전공필수는 모두 필수로, 전공선택은 편성 순서대로 추천으로 넣는다.

    추천은 그 학번이 그 전공에서 들어야 하는 학점(지금은 트랙 39, 학과와 전공 78)이 찰 때까지만 넣는다.
    IPP 과목은 넣지 않는다.
    opened와 years를 주면 그 학기에 열리지 않은 전공선택은 건너뛴다.
    """

    def listed(r: dict[str, Any]) -> dict[str, Any]:
        return {"code": r["code"], "name": r["name"], "year": r["year"], "term": r["semester"]}

    types = catalog.rules_for(cohort)["program_types"]
    whole = catalog.units[unit_id]["type"] in ("department", "major")
    need = types["intensive" if whole else "conv1"]["parts"][0]["subtotal"]
    rows = [r for r in catalog.unit_courses(unit_id) if not ipp_only(r)]
    find = _tagger(rows, opened or {}, years or {})
    must = [r for r in rows if r["category"] != "elective"]
    need -= sum(r["credits"] or 0 for r in must)
    out = [(r, True) for r in must]
    for r in rows:
        if r["category"] == "elective" and need > 0 and find(r, r["semester"]) is None:
            out.append((r, False))
            need -= r["credits"] or 0
    out.sort(key=lambda row: (row[0]["year"], row[0]["semester"], not row[1]))
    return [{**listed(r), "must": must} for r, must in out]


def unknown(items: list[dict[str, Any]], unit_id: str, catalog: Catalog) -> list[str]:
    """편성표에 없는 과목의 이름."""
    return [i["name"] for i in items if catalog.lookup(unit_id, i["code"], i["name"]) is None]


def offered(lectures: list[dict[str, Any]]) -> set[str]:
    """한 학기에 열린 과목. 과목코드와 이름을 함께 넣어, 코드가 없는 과목도 이름으로 찾는다."""
    return {key for row in lectures for key in (row["code"], norm(row["name"])) if not row["closed"]}


def tag(item: dict[str, Any], opened: Opened) -> str | None:
    """놓은 학기에 실제로 열렸는지. 그 학기의 강의를 모르면 표시하지 않는다.

    다른 학기에만 열렸으면 "학기 바뀜", 어느 학기에도 열리지 않았으면 "폐강"이다.
    """
    keys = {plan_key(item), norm(item["name"])}
    here, other = opened.get(item["term"]), opened.get(3 - item["term"])
    if here is None or keys & here:
        return None
    if other is None:
        return None
    return TAG["moved"] if keys & other else TAG["closed"]
