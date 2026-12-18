"""종정시의 공개 강의시간표에서 한 학기를 받아 파일로 저장하고, DB에 있는 것과 비교한다. DB는 고치지 않는다.

사용법: uv run python scripts/crawl_lectures.py 2026-2 --approved --out /tmp/lectures-2026-2.json
받은 파일을 DB에 넣으려면 scripts/import_lectures.py를 쓴다.

- 이 사이트의 robots.txt는 첫 화면 외 자동 수집을 막고 있다. 실수로 돌리는 일을 막으려고 --approved를 붙여야만 실행된다.
- 전공 약 110개를 2초 간격으로 받는다. 한 학기에 4분쯤 걸린다.
- 결과 파일은 저장소에 넣지 않는다.
"""

import argparse
import json
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from sqlalchemy import select  # noqa: E402

from app import db  # noqa: E402
from app.catalog import get_catalog  # noqa: E402
from app.lectures import build  # noqa: E402
from app.lectures_crawl import CrawlFailed, Fetcher, crawl  # noqa: E402
from app.store import store  # noqa: E402

SAME = ("name", "day_night", "method", "professor", "online_hours", "times", "grade_limit", "plan_code", "remark")


def compare(data: dict) -> None:
    """DB에 있는 같은 학기와 다른 점을 보여준다."""
    new = build(data, get_catalog())
    with store.engine.connect() as conn:
        rows = conn.execute(select(db.lecture).where(db.lecture.c.term == new.term)).mappings()
        old = {(r["code"], r["section"]): r for r in rows}
    got = {(r["code"], r["section"]): r for r in new.rows}
    print(f"분반 {len(got)}개 (DB {len(old)}개), 읽지 못함 {new.problems or '없음'}")
    print(f"새로 생김 {sorted(got.keys() - old.keys())}")
    print(f"없어짐 {sorted(old.keys() - got.keys())}")
    for name in SAME:
        changed = [(k, old[k][name], got[k][name]) for k in got.keys() & old.keys() if old[k][name] != got[k][name]]
        if changed:
            print(f"{name}: {len(changed)}개 다름. 예: {changed[:3]}")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("term", help="학기. 예: 2026-2")
    parser.add_argument("--out", type=Path, required=True, help="결과를 쓸 파일 (저장소 밖에 둔다)")
    parser.add_argument("--approved", action="store_true", help="학교의 허락을 받았음을 확인한다")
    args = parser.parse_args()
    if not args.approved:
        print("이 사이트는 robots.txt로 자동 수집을 막고 있어요. 허락받은 범위 안에서 돌린다면 --approved 를 붙이세요.")
        return 2
    contact = os.environ.get("CRAWL_CONTACT", "student project")
    try:
        data = crawl(Fetcher(contact), args.term, lambda line: print(line, flush=True))
    except CrawlFailed as error:
        print(f"멈췄어요: {error}", file=sys.stderr)
        return 1
    if not data["majors"]:
        print("아직 강의시간표가 나오지 않은 학기예요.")
        return 0
    args.out.write_text(json.dumps(data, ensure_ascii=False, indent=1))
    compare(data)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
