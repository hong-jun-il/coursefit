"""테스트는 PostgreSQL의 테스트 전용 데이터베이스에서만 돈다. 개발 DB는 건드리지 않는다.

- 기본: 로컬 docker compose의 coursefit_test 데이터베이스 (계정은 .env에서 읽는다). docker compose up -d db 로 띄운다.
- TEST_DATABASE_URL: 다른 곳의 테스트 DB 주소 (CI가 쓴다)
앱을 불러오기 전에 주소를 바꿔야 하므로 여기서 먼저 정한다.

테스트는 매번 모든 테이블을 지우고 다시 만든다. 그래서 이름이 _test로 끝나는 데이터베이스가 아니면 돌지 않는다.

종정시 세션도 로컬 Redis에 넣지 않고 메모리에 둔다 (app/sessions.py). .env에 Redis 설정이 있어도 쓰지 않는다.
"""

import atexit
import os
import shutil
import tempfile

import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.exc import OperationalError

from app import db  # .env를 읽는다. 엔진은 app.store를 불러올 때 만들어진다.

url = os.environ.get("TEST_DATABASE_URL") or db.local_url("coursefit_test")
if not (make_url(url).database or "").endswith("_test"):
    # 테스트는 테이블을 모두 지우고 다시 만든다. 개발 DB나 운영 DB를 가리키면 멈춘다.
    pytest.exit("테스트는 이름이 _test로 끝나는 데이터베이스에서만 돌아요.", returncode=1)
try:
    with create_engine(url).connect() as conn:
        conn.execute(text("select 1"))
except OperationalError:
    pytest.exit(
        "테스트용 PostgreSQL에 붙지 못했어요. 저장소 최상위에서 docker compose up -d db 로 띄워 주세요.", returncode=1
    )
os.environ["DATABASE_URL"] = url

os.environ["REDIS_URL"] = os.environ["REDIS_PASSWORD"] = ""
os.environ["KMOOC_API_KEY"] = ""  # 테스트에서는 K-MOOC 서버에 가지 않는다
os.environ["SENTRY_DSN"] = ""  # 테스트에서 난 에러를 Sentry로 보내지 않는다

# 커뮤니티 사진은 임시 폴더에 둔다. 버킷 설정이 있어도 쓰지 않는다
os.environ["PHOTO_BUCKET"] = ""
os.environ["PHOTO_DIR"] = tempfile.mkdtemp(prefix="coursefit-photos-")
atexit.register(shutil.rmtree, os.environ["PHOTO_DIR"], ignore_errors=True)


@pytest.fixture(autouse=True)
def fresh_standards():
    """관리자가 고친 기준을 잠깐 들고 있는 것(app/standards.py)이 다음 테스트로 넘어가지 않게 한다."""
    from app import standards

    standards.forget()
