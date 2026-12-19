"""데모 로그인용 가상 학생을 더 만든다 (data/demo/students.json). 실제 학생 정보가 아니다.

컴퓨터공학부 데모 둘(first, third)은 그대로 두고, 학부와 갈래가 다른 가상 학생을 더한다.
전공 과목은 학교 편성표(data/catalog)에서 학년·학기에 맞는 것을 고르고, 교양은 기존 데모 학생의 것을 쓴다.

    uv run python scripts/build_demo_students.py
"""

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.catalog import CATEGORY_KO, get_catalog  # noqa: E402

FILE = Path(__file__).resolve().parent.parent / "data" / "demo" / "students.json"
GRADES = ["A+", "A0", "B+", "A0", "B+", "A+", "B0"]


def majors(catalog, unit_id, slot, start, until, per_term):
    """편성표에서 학기마다 per_term개씩 고른다. 기초·필수를 먼저 넣는다. (학년, 학기) until은 수강 중이다."""
    order = {"basic": 0, "required": 1, "elective": 2}
    out, seen = [], set()
    year, term = 1, 1
    while (year, term) <= until:
        rows = [c for c in catalog.curriculum[unit_id] if (c["year"], c["semester"]) == (year, term)]
        rows = [c for c in rows if c["name"] not in seen and not c["name"].startswith("(IPP)")]
        for c in sorted(rows, key=lambda c: order[c["category"]])[:per_term]:
            seen.add(c["name"])
            out.append(
                {
                    "taken_year": start + year - 1,
                    "taken_term": term,
                    "code": c["code"],
                    "name": c["name"],
                    "credits": c["credits"],
                    "grade": None if (year, term) == until else GRADES[len(out) % len(GRADES)],
                    "category": CATEGORY_KO[c["category"]],
                    "slot": slot,
                    "liberal_group": None,
                    "liberal_area": None,
                    "state": "in_progress" if (year, term) == until else "done",
                }
            )
        year, term = (year, 2) if term == 1 else (year + 1, 1)
    return out


def build():
    catalog = get_catalog()
    data = json.loads(FILE.read_text())
    personas = data["personas"]
    first, third = personas["first"], personas["third"]
    liberal = lambda p: [c for c in p["courses"] if c["category"] in ("교필", "선필교", "일교", "일선")]  # noqa: E731

    def newcomer(name, unit):
        return {
            "name": name,
            "cohort": 2027,
            "admission_unit_id": unit,
            "day_night": "주간",
            "year": 1,
            "term": 1,
            "calendar_year": 2027,
            "calendar_term": 1,
            "program": {"type": "conv1", "track1": None, "track2": None, "status": "none"},
            "points": 0,
            "courses": [],
            "activities": [],
        }

    # 새내기 셋: 트랙제 학부, 학부 구분 없이 고르는 학부, 트랙이 없는 전공
    personas["freshman_social"] = newcomer("이하린", "au-sclscn-사회과학부")
    personas["freshman_open"] = newcomer("최유나", "au-crecon-2762")
    personas["freshman_major"] = newcomer("정민서", "au-hmnart-5650")

    # 1학년을 마친 ICT디자인학부 학생: 트랙을 고르기 직전이다. 1학년 과목은 학부의 여러 트랙 편성표에서 고른다
    design = []
    for unit in ("design-5175", "design-5147", "design-5126"):
        for c in majors(catalog, unit, None, 2026, (1, 2), 2):
            if c["name"] not in {d["name"] for d in design}:
                design.append({**c, "state": "done", "grade": c["grade"] or "A0"})
    personas["first_design"] = {
        **{k: v for k, v in first.items() if k not in ("courses", "activities")},
        "name": "한서윤",
        "admission_unit_id": "au-design-ICT디자인학부",
        "points": 80,
        "courses": [*liberal(first), *design[:4]],
        "activities": [],
    }

    # 3학년 2학기 사회과학부 학생: 1트랙 기업경영, 2트랙은 다른 단과대(디자인대학)의 패션마케팅
    social = [
        *majors(catalog, "sclscn-5330", 1, 2024, (3, 2), 2),
        *majors(catalog, "design-5105", 2, 2024, (3, 2), 2),
    ]
    personas["third_social"] = {
        **{k: v for k, v in third.items() if k not in ("courses", "activities")},
        "name": "윤도현",
        "admission_unit_id": "au-sclscn-사회과학부",
        "program": {"type": "conv1", "track1": "sclscn-5330", "track2": "design-5105", "status": "confirmed"},
        "points": 410,
        "courses": [*liberal(third), *social],
        "activities": [],
    }
    FILE.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n")
    for key, p in personas.items():
        print(key, p["admission_unit_id"], p["year"], p["term"], len(p["courses"]))


if __name__ == "__main__":
    build()
