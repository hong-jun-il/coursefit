"""테스트는 개발 DB를 건드리지 않는다.

기본은 메모리 SQLite에서 돈다. PostgreSQL에서 돌리려면 둘 중 하나를 쓴다.
- TEST_DB=postgres : 로컬 docker compose의 coursefit_test 데이터베이스 (계정은 .env에서 읽는다)
- TEST_DATABASE_URL : 그 주소 (CI가 쓴다)
앱을 불러오기 전에 주소를 바꿔야 하므로 여기서 먼저 정한다.

종정시 세션도 로컬 Redis에 넣지 않고 메모리에 둔다 (app/sessions.py). .env에 Redis 설정이 있어도 쓰지 않는다.
"""

import os

from app import db  # .env를 읽는다. 엔진은 app.store를 불러올 때 만들어진다.

if os.environ.get("TEST_DATABASE_URL"):
    os.environ["DATABASE_URL"] = os.environ["TEST_DATABASE_URL"]
elif os.environ.get("TEST_DB") == "postgres":
    os.environ["DATABASE_URL"] = db.local_url("coursefit_test")
else:
    os.environ["DATABASE_URL"] = "sqlite+pysqlite:///:memory:"

os.environ["REDIS_URL"] = os.environ["REDIS_PASSWORD"] = ""
