"""개발 DB를 비우고 시드 학생으로 다시 채운다 (온보딩 상태와 로드맵도 지워진다).

실행: uv run python scripts/reset_db.py
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.store import store  # noqa: E402

if __name__ == "__main__":
    store.reset()
    print(f"초기화 완료: {store.engine.url.render_as_string(hide_password=True)}")
