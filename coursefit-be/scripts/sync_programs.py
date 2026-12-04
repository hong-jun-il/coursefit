"""수집 파일(data/catalog/programs.json)의 비교과 프로그램을 DB에 옮겨 담는다.

백엔드를 다시 켜지 않아도 된다. 화면은 요청마다 DB에서 읽기 때문에 바로 반영된다.
어느 DB에 넣을지는 DATABASE_URL로 정한다 (없으면 docker compose의 로컬 DB).

실행: uv run python scripts/sync_programs.py
"""

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.catalog import DATA  # noqa: E402
from app.store import store  # noqa: E402

SOURCE = DATA / "catalog" / "programs.json"

if __name__ == "__main__":
    if not SOURCE.exists():
        sys.exit(f"{SOURCE}가 없어요. 먼저 scripts/crawl_programs.py를 돌리세요.")
    payload = json.loads(SOURCE.read_text())
    store.init()  # 테이블이 아직 없는 DB에서도 돌 수 있게 한다
    before = len(store.programs())
    count = store.sync_programs(payload["programs"])
    after = len(store.programs())
    where = store.engine.url.render_as_string(hide_password=True)
    print(f"{count}건 반영 (새로 {after - before}건, DB 전체 {after}건) → {where}")
    print(f"수집 시각: {payload['meta']['updated_at']}")
