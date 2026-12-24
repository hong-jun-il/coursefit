"""수강 수요 (시안 A3): 과목마다 시간표에 담은 학생과 로드맵에 넣은 학생을 센다."""

from collections import Counter
from collections.abc import Iterable
from typing import Any

from app.catalog import CATEGORY_KO, Catalog, first_opens, norm

MAJOR = ("전기", "전필", "전선")  # 화면에 적는 순서이기도 하다

# 담은 학생: 분반 번호 → [(학생, 학년)]. 로드맵에 넣은 학생: 과목코드나 이름 → {학생: 학년}
Picks = dict[int, list[tuple[str, int]]]
Plans = dict[str, dict[str, int]]


def plans_by_course(rows: Iterable[tuple[str, int, str | None, str]]) -> Plans:
    """로드맵의 과목 줄 (학생, 학년, 과목코드, 이름)을 과목마다 모은다. 코드와 이름 양쪽으로 찾을 수 있게 둔다."""
    out: Plans = {}
    for student, year, code, name in rows:
        for key in {code or norm(name), norm(name)}:
            out.setdefault(key, {})[student] = year
    return out


def _planned(code: str | None, name: str, plans: Plans) -> dict[str, int]:
    return {**plans.get(norm(name), {}), **(plans.get(code, {}) if code else {})}


def _years(students: Iterable[int]) -> list[dict[str, int]]:
    """학년마다 몇 명인지. 정규 학기를 넘긴 학생은 4학년에 더한다."""
    return [{"year": year, "count": n} for year, n in sorted(Counter(min(y, 4) for y in students).items())]


def opened(lectures: list[dict[str, Any]], unit_ids: set[str], picks: Picks, plans: Plans) -> list[dict[str, Any]]:
    """열린 과목. 분반 하나에 담은 학생이 많은 과목부터."""
    rows: dict[str, dict[str, Any]] = {}
    for lecture in lectures:
        mine = [u for u in lecture["units"] if u["unit_id"] in unit_ids and u["category"] in MAJOR]
        if not mine:
            continue
        row = rows.setdefault(
            lecture["code"],
            {
                "code": lecture["code"],
                "name": lecture["name"],
                "categories": set(),
                "credits": mine[0]["credits"],
                "sections": [],
                "students": {},
            },
        )
        row["categories"] |= {u["category"] for u in mine}
        found = picks.get(lecture["id"], [])
        row["students"].update(found)
        row["sections"].append(
            {
                "section": lecture["section"],
                "day_night": lecture["day_night"],
                "times": lecture["times"],
                "count": len(found),
            }
        )
    out = []
    for row in rows.values():
        students = row.pop("students")
        out.append(
            {
                **row,
                "category": "·".join(c for c in MAJOR if c in row["categories"]),
                "picked": len(students),
                "per_section": round(len(students) / len(row["sections"])),
                "planned": len(_planned(row["code"], row["name"], plans)),
                "years": _years(students.values()),
            }
        )
        out[-1].pop("categories")
    return sorted(out, key=lambda r: (-r["picked"] / len(r["sections"]), -r["planned"], r["name"]))


def not_opened(
    lectures: list[dict[str, Any]], unit_ids: set[str], term: str, plans: Plans, catalog: Catalog
) -> list[dict[str, Any]]:
    """그 학기에 편성됐지만 열리지 않은 과목. 로드맵에 넣은 학생이 많은 과목부터."""
    year, half = map(int, term.split("-"))
    open_now = {key for row in lectures for key in (row["code"], norm(row["name"]))}
    rows: dict[str, dict[str, Any]] = {}
    for unit_id in sorted(unit_ids):
        for r in catalog.curriculum.get(unit_id, []):
            key = r["code"] or norm(r["name"])
            if r["semester"] != half or first_opens(r) > year or {r["code"], norm(r["name"])} & open_now:
                continue
            row = rows.setdefault(
                key,
                {"code": r["code"], "name": r["name"], "categories": set(), "credits": r["credits"], "year": r["year"]},
            )
            row["categories"].add(CATEGORY_KO[r["category"]])
    out = []
    for row in rows.values():
        students, categories = _planned(row["code"], row["name"], plans), row.pop("categories")
        category = "·".join(c for c in MAJOR if c in categories)
        out.append(
            {**row, "term": half, "category": category, "planned": len(students), "years": _years(students.values())}
        )
    return sorted(out, key=lambda r: (-r["planned"], r["year"], r["name"]))
