"""트랙(전공) 역량 인증기준을 seed의 graduation_by_unit.json에서 읽어 data/catalog/track_certification.json으로 만든다.

사용법: uv run python scripts/build_track_certification.py <seed 폴더 경로>

2026 트랙가이드북의 "트랙(전공) 역량 인증기준" 글을 글머리표(•)마다 나눈다.
- "다음 조건 중 N개 이상 충족 : A, B, C"는 N과 선택지 A, B, C로 나눈다.
- "~ 권장"으로 끝나는 줄은 선택지가 아니라 덧붙이는 말(notes)로 둔다.
- 그 밖의 줄은 그대로 선택지로 둔다. 몇 개를 채워야 하는지는 글에 적혀 있을 때만 넣는다 (min).
글머리표가 줄을 넘어가면 이어 붙인다. 가이드북에 없는 단위는 선택지가 빈 채로 둔다.
"""

import json
import re
import sys
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "data" / "catalog" / "track_certification.json"
# 가이드북 글의 띄어쓰기·오타를 고쳐 화면 문구(시안)에 맞춘다. 뜻은 바꾸지 않는다.
WORDING = {
    "졸업논문발표": "졸업논문 발표",
    "전공 관련 자격증 취득(정보처리기사 등)": "전공 자격증 (정보처리기사 등)",
    "캡스톤디자인발표회 작품 출품": "캡스톤디자인 발표회 작품 출품",
    "캡스톤디자인 발표회 작픔 출품": "캡스톤디자인 발표회 작품 출품",
    "교내·외 공모전 입상": "교내외 공모전 입상",
}


def kind_of(text: str) -> str | None:
    """선택지를 로드맵에 담은 것과 이어 볼 수 있는 종류."""
    for kind, word in (("capstone", "캡스톤"), ("certificate", "자격증"), ("contest", "공모전"), ("thesis", "논문")):
        if word in text:
            return kind
    return None


def parse(text: str) -> dict:
    text = text.replace("\u0007", " ")
    bullets = [" ".join(b.split()) for b in text.split("•")]
    options: list[str] = []
    notes: list[str] = []
    minimum = None
    for b in bullets:
        if not b:
            continue
        m = re.match(r"다음 조건 중 (\d+)개 이상 충족\s*:\s*(.+)", b)
        if m:
            minimum = int(m.group(1))
            options += [o.strip() for o in m.group(2).split(",") if o.strip()]
        elif b.endswith("권장"):
            notes.append(b.removesuffix("권장").strip().replace("Github", "GitHub") + "도 권장해요")
        else:
            options.append(b)
    options = [WORDING.get(o, o) for o in options]
    return {
        "min": minimum,
        "options": [{"text": o, "kind": kind_of(o)} for o in options],
        "notes": notes,
    }


def main(seed_dir: Path) -> None:
    raw = json.loads((seed_dir / "graduation_by_unit.json").read_text())
    units = json.loads((OUT.parent / "units.json").read_text())["units"]
    known = {u["id"] for u in units}
    out: dict[str, dict] = {}
    for r in raw["requirements"]:
        if r["unitId"] not in known:
            continue
        guide = r.get("guidebook2026") or {}
        entry = parse(guide["text"]) if guide.get("text") else {"min": None, "options": [], "notes": []}
        entry["source"] = f"2026 트랙가이드북 {guide['printedPage']}쪽" if guide.get("printedPage") else None
        out[r["unitId"]] = entry
    meta = {
        "builtFrom": "한성대_교육과정_자료/seed/graduation_by_unit.json",
        "collectedOn": raw["meta"].get("collectedOn"),
        "note": "2026 트랙가이드북의 트랙(전공) 역량 인증기준. min은 글에 '몇 개 이상'이 적혀 있을 때만 있다.",
    }
    OUT.write_text(json.dumps({"meta": meta, "tracks": out}, ensure_ascii=False, indent=1) + "\n")
    print(f"tracks {len(out)}, with options {sum(1 for e in out.values() if e['options'])}")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
