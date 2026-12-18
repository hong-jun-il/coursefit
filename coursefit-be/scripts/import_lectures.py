"""파일로 받아 둔 강의시간표를 DB에 넣는다. 학교 사이트에는 가지 않는다.

실행: uv run python scripts/import_lectures.py <hsuinfo-2026-2.json> [...]
파일은 hsu-auto-scheduler의 수집기가 만든 것이다. 같은 학기를 다시 넣으면 새 파일의 값으로 바뀐다.
"""

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.catalog import get_catalog  # noqa: E402
from app.lectures import build  # noqa: E402
from app.store import store  # noqa: E402


def main(files: list[str]) -> None:
    if not files:
        sys.exit(__doc__)
    store.init()
    for file in files:
        new = build(json.loads(Path(file).read_text()), get_catalog())
        result = store.sync_lectures(new)
        print(f"{new.term}: {result}")
        for key, reason in new.problems.items():
            print(f"  읽지 못함 {key}: {reason}")


if __name__ == "__main__":
    main(sys.argv[1:])
