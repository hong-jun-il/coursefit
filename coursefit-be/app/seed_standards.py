"""비어 있는 기준을 학교 자료로 채운다: 트랙마다의 추천 과목(2021~2026학번)과 졸업 인증.

    uv run python -m app.seed_standards            # 무엇을 넣을지 보여주기만 한다
    uv run python -m app.seed_standards --apply    # 넣는다

그 트랙이 속한 단과대의 이름으로 넣는다. 단과대 관리자가 화면에서 저장한 것과 똑같이 바로 적용되고 이력이 남는다.
한 번이라도 관리자가 저장한 기준은 건드리지 않으므로 여러 번 돌려도 된다.
- 추천 과목: data/catalog/college_plans.json (scripts/build_college_plans.py가 만든다)
- 졸업 인증: data/catalog/standard_drafts.json. 몇 개를 채워야 하는지 자료에 없으면 모두 채우는 것으로 적었다.
  졸업할 수 없는 학생에게 채웠다고 보이지 않게 하려는 것이다.
운영에서는 백엔드 파드 안에서 돌린다: kubectl -n coursefit exec deploy/backend -- python -m app.seed_standards
"""

import argparse
import json
from collections import Counter
from typing import Any

from app import standards
from app.catalog import DATA, get_catalog
from app.standards import Kind
from app.store import store

NAMES: dict[Kind, str] = {"curriculum": "추천 과목", "certification": "졸업 인증"}


def todo() -> list[tuple[Kind, str, str, Any]]:
    """아직 아무도 저장하지 않은 기준과 넣을 값: (종류, 키, 트랙, 값)."""
    plans = json.loads((DATA / "catalog" / "college_plans.json").read_text())
    rows: list[tuple[Kind, str, str, Any]] = []
    saved = standards.every("curriculum")
    for unit_id, items in plans["plans"].items():
        for cohort in plans["meta"]["cohorts"]:
            key = f"{unit_id}:{cohort}"
            # 교육과정이 바뀐 트랙은 옛 학번에게 옛 교육과정의 추천을 넣는다
            before = plans["older"].get(unit_id) if cohort <= plans["meta"]["until"] else None
            if key not in saved:
                rows.append(("curriculum", key, unit_id, before or items))
    for unit_id, state in standards.every("certification").items():
        if state.version == 0 and state.draft is not None:
            rows.append(("certification", unit_id, unit_id, state.draft))
    return rows


def main() -> int:
    parser = argparse.ArgumentParser(description="비어 있는 추천 과목과 졸업 인증을 학교 자료로 채운다.")
    parser.add_argument("--apply", action="store_true", help="보여주기만 하지 않고 DB에 넣는다")
    args = parser.parse_args()
    store.init()
    units, rows = get_catalog().units, todo()
    count: Counter[tuple[str, Kind]] = Counter()
    skipped = 0
    for kind, key, unit_id, data in rows:
        college = units[unit_id]["college"]
        if args.apply:
            try:
                standards.apply(kind, key, data, college, seen=0)
            except standards.Changed:  # 그 사이에 관리자가 먼저 저장했다
                skipped += 1
                continue
        count[college, kind] += 1
    for (college, kind), n in sorted(count.items()):
        print(f"{college}  {NAMES[kind]} {n}개")
    print(f"{'넣었다' if args.apply else '넣을 것'}: {sum(count.values())}개")
    if skipped:
        print(f"그 사이에 관리자가 저장해 건너뛴 것: {skipped}개")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
