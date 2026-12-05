"""개발 DB의 테이블을 모두 지우고 빈 테이블로 다시 만든다 (학생, 온보딩 상태, 로드맵, 비교과가 지워진다).

실행: uv run python scripts/reset_db.py
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.store import store  # noqa: E402

if __name__ == "__main__":
    store.reset()
    print(f"초기화 완료: {store.engine.url.render_as_string(hide_password=True)}")
