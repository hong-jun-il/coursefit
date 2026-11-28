"""테스트는 개발 DB를 건드리지 않는다.

기본은 메모리 SQLite에서 돌고, TEST_DATABASE_URL을 주면 그 PostgreSQL(coursefit_test)에서 돈다.
앱을 불러오기 전에 주소를 바꿔야 하므로 여기서 먼저 정한다.
"""

import os

os.environ["DATABASE_URL"] = os.environ.get("TEST_DATABASE_URL", "sqlite+pysqlite:///:memory:")
