"""트랙 졸업 인증: 트랙마다의 인증기준과, 로드맵에서 그 기준을 채울 것으로 보이는 항목.

인증기준은 2026 트랙가이드북의 "트랙(전공) 역량 인증기준"이고 (data/catalog/track_certification.json),
관리자가 고쳐 적용한 트랙은 그 값을 쓴다 (app/standards.py).
선택지와 로드맵 항목은 종류(kind)로 잇는다.
실제로 인정되는지는 트랙이 심사하므로, 여기서는 이을 만한 것을 보여 줄 뿐이다.
- capstone: 그 트랙 편성표의 전공필수 가운데 이름에 "캡스톤"이 든 과목 (들었거나, 듣고 있거나, 계획에 담은 것)
- certificate: 계획에 담았거나 지난 학기에 땄다고 적은 자격증
- contest: 계획에 담았거나 지난 학기에 했다고 적은 교외 활동 가운데 종류가 공모전인 것
- thesis: 계획에 담았거나 지난 학기에 했다고 적은 활동 가운데 이름에 "논문"이 든 것
"""

from typing import Any

from app.catalog import Catalog
from app.models import Student
from app.rules.progress import taken_term_index
from app.rules.settle import ahead

STATE_ORDER = {"planned": 0, "current": 1, "done": 2}


def _term(index: int) -> tuple[int, int]:
    return index // 2 + 1, index % 2 + 1


def _capstones(student: Student, plan: dict[str, Any] | None, catalog: Catalog, unit_id: str) -> list[dict[str, Any]]:
    def is_capstone(code: str | None, name: str) -> bool:
        hit = catalog.lookup(unit_id, code, name)
        return "캡스톤" in name and hit is not None and hit["category"] == "required"

    out = []
    index_of = taken_term_index(student)
    for c in student.courses:
        if is_capstone(c.code, c.name):
            year, term = _term(index_of[(c.taken_year, c.taken_term)])
            state = "done" if c.state == "done" else "current"
            out.append({"name": c.name, "year": year, "term": term, "state": state})
    for t in ahead(student, plan or {})["terms"]:
        for item in t["items"]:
            if item["lane"] == "교과" and is_capstone(item.get("code"), item["name"]):
                out.append({"name": item["name"], "year": t["year"], "term": t["term"], "state": "planned"})
    return out


def _matches(kind: str, lane: str, name: str, activity: str | None) -> bool:
    """활동이 그 선택지(kind)와 이어지는지."""
    return (
        (kind == "certificate" and lane == "자격증")
        or (kind == "contest" and lane == "교외" and activity == "공모전")
        or (kind == "thesis" and lane != "교과" and "논문" in name)
    )


def _activities(student: Student, plan: dict[str, Any] | None, kind: str) -> list[dict[str, Any]]:
    out = [
        {"name": p.name, "year": p.year, "term": p.term, "state": "done"}
        for p in student.past_activities
        if _matches(kind, p.lane, p.name, p.activity)
    ]
    for t in (plan or {}).get("terms", []):
        for item in t["items"]:
            if _matches(kind, item["lane"], item["name"], item.get("activity")):
                out.append({"name": item["name"], "year": t["year"], "term": t["term"], "state": "planned"})
    return out


def tracks(student: Student, plan: dict[str, Any] | None, catalog: Catalog) -> list[dict[str, Any]]:
    """학생의 트랙마다 인증기준과 이어 볼 수 있는 로드맵 항목."""
    out = []
    for slot, unit_id in ((1, student.program.track1), (2, student.program.track2)):
        if not unit_id:
            continue
        rule = catalog.certification_rule(unit_id, student.cohort)
        options = []
        for option in rule["options"]:
            kind = option["kind"]
            if kind == "capstone":
                matches = _capstones(student, plan, catalog, unit_id)
            elif kind:
                matches = _activities(student, plan, kind)
            else:
                matches = []
            matches.sort(key=lambda m: -STATE_ORDER[m["state"]])
            options.append({"text": option["text"], "matches": matches})
        out.append(
            {
                "slot": slot,
                "unit_id": unit_id,
                "name": catalog.unit_name(unit_id),
                "passed": slot in student.certified_slots,
                "min": rule["min"],
                "options": options,
            }
        )
    return out
