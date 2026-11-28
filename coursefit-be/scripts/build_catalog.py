"""수집한 seed JSON에서 백엔드가 읽는 기준 데이터(data/catalog)를 만든다.

사용법: uv run python scripts/build_catalog.py <seed 폴더 경로>
"""

import json
import re
import sys
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "data" / "catalog"
# 일반 학부생이 고를 수 있는 단과대만 담는다 (외국인·성인학습자 전용 단과대와 교양대학 제외).
COLLEGES = {"hmnart", "sclscn", "design", "eng", "crecon"}
CATEGORY = {"major_basic": "basic", "major_required": "required", "major_elective": "elective"}


def norm(name: str) -> str:
    return re.sub(r"[\sㆍ·・]", "", name)


def main(seed_dir: Path) -> None:
    raw_units = json.loads((seed_dir / "units.json").read_text())
    raw_courses = json.loads((seed_dir / "courses.json").read_text())["courses"]
    raw_guides = json.loads((seed_dir / "track_guide.json").read_text())["guides"]
    college_2027 = {c["id"]: c.get("name2027") for c in raw_units["colleges"]}
    divisions_per_college: dict[str, set[str]] = {}

    units, admission_units = [], {}
    for u in raw_units["units"]:
        if u["collegeId"] not in COLLEGES:
            continue
        if u["division"]:
            divisions_per_college.setdefault(u["collegeId"], set()).add(u["division"])
        if u["type"] == "school":
            kind, au_id, au_name = "undeclared", f"au-{u['id']}", u["name"]
        elif u["type"] == "track" and u["division"]:
            kind, au_id, au_name = (
                "track_division",
                f"au-{u['collegeId']}-{norm(u['division'])}",
                u["division"],
            )
        elif u["type"] in ("department", "major"):
            kind, au_id, au_name = u["type"], f"au-{u['id']}", u["name"]
        else:  # 소속 학부가 없는 트랙(창업트랙): 2트랙으로만 고를 수 있다
            kind, au_id, au_name = None, None, None
        if au_id:
            au = admission_units.setdefault(
                au_id, {"id": au_id, "name": au_name, "kind": kind, "college": u["college"], "unit_ids": []}
            )
            if kind != "undeclared":
                au["unit_ids"].append(u["id"])
        restriction = None
        if u["division"] == "컴퓨터공학부":
            restriction = "cs_condition"
        elif u["collegeId"] == "crecon" and u["type"] == "department":
            restriction = "quota30"
        units.append(
            {
                "id": u["id"],
                "name": u["name"],
                "type": u["type"],
                "college": u["college"],
                "college_2027": college_2027.get(u["collegeId"]),
                "division": u["division"],
                "admission_unit_id": au_id,
                "selectable": u["type"] != "school",
                "restriction": restriction,
                "change_2027": u.get("change2027"),
            }
        )
    unit_ids = {u["id"] for u in units}
    by_name = {norm(u["name"]): u for u in units}

    curriculum: dict[str, list] = {}
    for c in raw_courses:
        if c["unitId"] not in unit_ids or c["category"] not in CATEGORY:
            continue
        curriculum.setdefault(c["unitId"], []).append(
            {
                "code": c["code"],
                "name": c["name"],
                "credits": c["credits"] or 3,
                "category": CATEGORY[c["category"]],
                "year": c["year"],
                "semester": c["semester"],
            }
        )

    careers, linked = {}, {}
    by_id = {u["id"]: u for u in units}
    for g in raw_guides:
        uid = g["unitId"]
        if uid not in unit_ids:
            continue
        lines = [ln.strip() for ln in (g["careers"] or "").split("\n") if ln.strip()]
        careers[uid] = {"summary": lines[0] if lines else None, "titles": lines[1:]}
        me = by_id[uid]
        items = []
        for tid in g["linkedUnitIdsByNameMatch"]:
            if tid not in by_id or tid == uid:
                continue
            t = by_id[tid]
            if t["college"] != me["college"]:
                kind = "mix"
            elif t["division"] == me["division"]:
                kind = "deepen"
            else:
                kind = "widen"
            items.append({"target": tid, "kind": kind, "rank": None, "career": None, "verified": False})
        linked[uid] = items

    overrides = json.loads((OUT / "linked_overrides.json").read_text())["overrides"]
    for name, rows in overrides.items():
        uid = by_name[norm(name)]["id"]
        linked[uid] = [
            {
                "target": by_name[norm(r["target"])]["id"],
                "kind": r["kind"],
                "rank": r["rank"],
                "career": r["career"],
                "verified": True,
            }
            for r in rows
        ]

    meta = {"builtFrom": "한성대_교육과정_자료/seed", "collectedOn": raw_units["meta"].get("collectedOn")}

    def dump(name: str, data: dict) -> None:
        (OUT / name).write_text(json.dumps({"meta": meta, **data}, ensure_ascii=False, indent=1))

    dump("units.json", {"admission_units": list(admission_units.values()), "units": units})
    dump("curriculum.json", {"curriculum": curriculum})
    dump("careers.json", {"careers": careers})
    dump("linked.json", {"linked": linked})
    print(f"units {len(units)}, admission units {len(admission_units)}")
    print(f"curriculum units {len(curriculum)}, guides {len(careers)}")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
