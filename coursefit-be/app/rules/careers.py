"""하고 싶은 일에서 트랙 찾기 (시안 1f)와 트랙 상세 (시안 1f-4).

직업과 트랙의 연결은 트랙가이드북의 "졸업 후 진로"를 따른다 (data/catalog/career_jobs.json).
하는 일 묶음은 이 서비스가 나눈 것이다. 직업이 과목을 정하지는 않는다. 로드맵은 고른 트랙으로 만든다.
"""

from typing import Any

from app.catalog import Catalog, ipp_only
from app.models import Student
from app.rules.interest import second_track_groups

CAREERS_SHOWN = 8


def job(catalog: Catalog, job_id: str | None) -> dict[str, Any] | None:
    return next((j for j in catalog.career_jobs if j["id"] == job_id), None)


def tracks_for(student: Student, job_id: str, catalog: Catalog) -> dict[str, list[dict[str, Any]]]:
    """그 일로 이어지는 트랙. mine은 1트랙으로 고를 수 있는 것, others는 2트랙으로만 들을 수 있는 것이다."""
    first = set(catalog.first_track_options(student.admission_unit_id, student.day_night))
    found = job(catalog, job_id)
    out: dict[str, list[dict[str, Any]]] = {"mine": [], "others": []}
    for row in found["units"] if found else []:
        unit = catalog.units[row["unit_id"]]
        if not unit["selectable"]:
            continue
        card = {**catalog.unit_brief(row["unit_id"]), "score": 0, "reasons": [], "careers": row["titles"]}
        out["mine" if row["unit_id"] in first else "others"].append(card)
    return out


def second_tracks(track1: str, job_id: str, catalog: Catalog) -> list[dict[str, Any]]:
    """2트랙 후보: 고른 일로 이어지는 트랙을 먼저, 그다음 가이드북이 1트랙과 함께 추천한 트랙."""
    linked = second_track_groups(track1, catalog)["groups"]
    rows = {u["id"]: u for kind in ("mix", "widen", "deepen") for u in linked[kind]}
    found = job(catalog, job_id)
    out: list[dict[str, Any]] = []
    for row in found["units"] if found else []:
        unit_id = row["unit_id"]
        if unit_id != track1 and catalog.units[unit_id]["selectable"]:
            same = rows.pop(unit_id, None) or {**catalog.unit_brief(unit_id), "rank": None}
            out.append({**same, "career": ", ".join(row["titles"])})
    return out + list(rows.values())


def detail(unit_id: str, catalog: Catalog) -> dict[str, Any]:
    """트랙 하나를 고르기 전에 볼 내용. 자료가 없는 것은 비워 둔다."""
    order = {"basic": 0, "required": 1, "elective": 2}
    years: dict[int, dict[int, list[dict[str, Any]]]] = {}
    for r in sorted(catalog.curriculum.get(unit_id, []), key=lambda r: order[r["category"]]):
        if ipp_only(r):  # IPP에 참여할 때만 듣는 과목이다
            continue
        terms = years.setdefault(r["year"], {1: [], 2: []})
        if all(c["name"] != r["name"] for c in terms[r["semester"]]):
            terms[r["semester"]].append({"name": r["name"], "category": r["category"]})
    groups = second_track_groups(unit_id, catalog)["groups"]
    certification = catalog.track_certification.get(unit_id) or {"min": None, "options": []}
    return {
        **catalog.unit_brief(unit_id),
        "goals": catalog.track_goals.get(unit_id, []),
        "careers": catalog.job_titles(unit_id)[:CAREERS_SHOWN],
        "years": [{"year": y, "terms": [years[y][1], years[y][2]]} for y in sorted(years)],
        "certification": {"min": certification["min"], "options": [o["text"] for o in certification["options"]]},
        # 방향마다 추천 1순위 하나씩
        "pairs": [groups[kind][0] for kind in ("mix", "widen", "deepen") if groups[kind]],
    }
