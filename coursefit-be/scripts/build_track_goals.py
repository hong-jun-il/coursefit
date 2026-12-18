"""트랙 상세 화면의 소개(교육목표)를 seed의 track_guide.json에서 읽어 data/catalog/track_goals.json으로 만든다.

사용법: uv run python scripts/build_track_goals.py <seed 폴더 경로>

2026 트랙가이드북의 "교육목표"를 그대로 옮긴다. 글머리표가 있으면 줄마다 나누고, 없으면 줄바꿈을 이어 붙인다.
"""

import json
import re
import sys
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "data" / "catalog" / "track_goals.json"


def clean(text: str) -> list[str]:
    bullets = text.count("•")
    lines = [" ".join(x.split()) for x in re.split(r"[•\n]", text)]
    lines = [x for x in lines if x]
    # 글머리표가 한 줄에 하나씩이면 줄마다 하나의 목표다. 하나뿐이거나 없으면 한 문장이 줄을 넘어간 것이다.
    return lines if bullets > 1 and len(lines) == bullets else [" ".join(lines)] if lines else []


def main(seed: Path) -> None:
    guides = json.loads((seed / "track_guide.json").read_text())["guides"]
    units = {u["id"] for u in json.loads((OUT.parent / "units.json").read_text())["units"]}
    goals = {g["unitId"]: clean(g.get("educationGoal") or "") for g in guides if g["unitId"] in units}
    data = {
        "meta": {"source": "2026 트랙가이드북의 트랙별 교육목표"},
        "goals": {k: v for k, v in sorted(goals.items()) if v},
    }
    OUT.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
