"""관리자가 학년·학기마다 놓는 추천 과목 (시안 A2). 과목은 학교의 편성표에 있는 것만 놓는다."""

from typing import Any

from app.catalog import CATEGORY_KO, Catalog, ipp_only, norm
from app.rules.standards import plan_key

TAG = {"moved": "학기 바뀜", "closed": "폐강"}


def courses(unit_id: str, catalog: Catalog, opened: dict[int, set[str]]) -> list[dict[str, Any]]:
    """그 트랙의 편성표. 두 학기에 올라 있는 과목은 앞의 것만 남긴다. tags는 1학기나 2학기에 놓으면 붙을 표시다."""
    out = []
    for r in catalog.unit_courses(unit_id):
        course = {"code": r["code"], "name": r["name"], "year": r["year"], "term": r["semester"]}
        tags = [tag({**course, "term": half}, opened) for half in (1, 2)]
        out.append({**course, "category": CATEGORY_KO[r["category"]], "credits": r["credits"] or 0, "tags": tags})
    return out


def by_curriculum(
    unit_id: str, cohort: int, catalog: Catalog, opened: dict[int, set[str]] | None = None
) -> list[dict[str, Any]]:
    """편성표대로 채운 것: 전공기초와 전공필수는 모두 필수로, 전공선택은 편성 순서대로 추천으로 넣는다.

    추천은 그 학번이 그 전공에서 들어야 하는 학점(지금은 트랙 39, 학과와 전공 78)이 찰 때까지만 넣는다.
    IPP 과목은 넣지 않는다.
    opened를 주면 그 학기에 열리지 않은 전공선택은 건너뛴다.
    """

    def listed(r: dict[str, Any]) -> dict[str, Any]:
        return {"code": r["code"], "name": r["name"], "year": r["year"], "term": r["semester"]}

    types = catalog.rules_for(cohort)["program_types"]
    whole = catalog.units[unit_id]["type"] in ("department", "major")
    need = types["intensive" if whole else "conv1"]["parts"][0]["subtotal"]
    rows = [r for r in catalog.unit_courses(unit_id) if not ipp_only(r)]
    must = [r for r in rows if r["category"] != "elective"]
    need -= sum(r["credits"] or 0 for r in must)
    out = [(r, True) for r in must]
    for r in rows:
        if r["category"] == "elective" and need > 0 and tag(listed(r), opened or {}) is None:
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


def tag(item: dict[str, Any], opened: dict[int, set[str]]) -> str | None:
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
