"""데이터베이스 연결과 테이블 정의. 학생 쪽 데이터만 DB에 둔다 (기준 데이터는 data/catalog의 파일).

학생이 직접 만든 것(온보딩 답, 로드맵, 담아 둔 비교과)과 그것을 매어 둘 학생 자리만 둔다.
종정시에서 읽은 이름, 이수 과목, 성적은 DB에 넣지 않는다. 예외는 학생이 직접 공개한 선배 로드맵(shared_roadmap)이다.
"""

import os
from pathlib import Path

from dotenv import load_dotenv
from sqlalchemy import (
    JSON,
    Boolean,
    Column,
    DateTime,
    ForeignKey,
    Integer,
    MetaData,
    String,
    Table,
    Text,
    create_engine,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.engine import URL, Engine
from sqlalchemy.pool import StaticPool

# 접속 정보는 코드에 적지 않는다. 환경 변수에서 읽고, 로컬에서는 .env 파일이 그 역할을 한다.
# 이미 설정된 환경 변수가 먼저다. 그다음 coursefit-be/.env, 그다음 저장소 최상위의 .env다.
# 최상위의 .env는 docker compose와 함께 쓰는 파일이다.
_BACKEND = Path(__file__).resolve().parent.parent
load_dotenv(_BACKEND / ".env")
load_dotenv(_BACKEND.parent / ".env")


def local_url(database: str | None = None) -> str:
    """docker compose로 띄운 로컬 PostgreSQL의 주소. 계정은 .env의 POSTGRES_* 값에서 읽는다."""
    password = os.environ.get("POSTGRES_PASSWORD")
    if not password:
        raise RuntimeError(
            "DB 접속 정보가 없어요. 저장소 최상위에서 .env.example을 .env로 복사하고 POSTGRES_PASSWORD를 적거나, "
            "DATABASE_URL 환경 변수를 넣어 주세요."
        )
    url = URL.create(
        "postgresql+psycopg",
        username=os.environ.get("POSTGRES_USER", "coursefit"),
        password=password,
        host=os.environ.get("POSTGRES_HOST", "localhost"),
        port=int(os.environ.get("POSTGRES_PORT", "5432")),
        database=database or os.environ.get("POSTGRES_DB", "coursefit"),
    )
    return url.render_as_string(hide_password=False)


def database_url() -> str:
    """붙을 DB의 주소. DATABASE_URL이 있으면 그것을, 없으면 로컬 DB 주소를 쓴다."""
    return os.environ.get("DATABASE_URL") or local_url()


metadata = MetaData()
# PostgreSQL에서는 JSONB, 테스트용 SQLite에서는 일반 JSON으로 저장한다.
Json = JSON().with_variant(JSONB(), "postgresql")

# 학생 자리. 온보딩 답, 로드맵, 담아 둔 비교과를 학번에 매어 두려고 둔다.
# 이름, 이수 과목, 성적, 비교과 포인트는 여기에 없다. 로그인해 있는 동안 세션에만 있다 (app/sessions.py).
student = Table(
    "student",
    metadata,
    Column("id", String(20), primary_key=True),  # 학번
    Column("cohort", Integer, nullable=False),  # 입학년도
    Column("admission_unit_id", String(80), nullable=False),  # 소속
    Column("year", Integer, nullable=False),  # 마지막으로 로그인했을 때의 학년
    Column("program_type", String(20), nullable=False),
    Column("track1_id", String(40)),
    Column("track2_id", String(40)),
    Column("program_status", String(20), nullable=False),
    Column("created_at", DateTime(timezone=True), nullable=False),  # 처음 로그인한 때
)

onboarding = Table(
    "onboarding",
    metadata,
    Column("student_id", String(20), ForeignKey("student.id", ondelete="CASCADE"), primary_key=True),
    Column("branch", String(30), nullable=False),
    Column("consent", Boolean, nullable=False, default=False),
    Column("completed_at", DateTime(timezone=True)),
    # 단계에서 답한 내용 (방법, 관심 분야, 고른 트랙, 테스트 답 등)
    Column("answers", Json, nullable=False),
)

roadmap = Table(
    "roadmap",
    metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("student_id", String(20), ForeignKey("student.id", ondelete="CASCADE"), index=True, nullable=False),
    Column("kind", String(20), nullable=False),  # explore | main
    Column("data", Json, nullable=False),
)


# 비교과 프로그램. 수집 스크립트가 만든 data/catalog/programs.json을 백엔드가 시작할 때 옮겨 담는다.
program = Table(
    "program",
    metadata,
    Column("id", Integer, primary_key=True, autoincrement=False),  # 스마트자기관리시스템의 프로그램 번호
    Column("title", String(300), nullable=False),
    Column("url", String(300), nullable=False),
    Column("topic", String(300)),
    Column("institution", String(100)),
    Column("department", String(100)),
    Column("category", String(40)),
    Column("subcategory", String(40)),
    Column("points", Integer),
    Column("kind", String(10)),
    Column("capacity", Integer),
    Column("apply_start", DateTime(timezone=True)),
    Column("apply_end", DateTime(timezone=True), index=True),
    Column("run_start", DateTime(timezone=True)),
    Column("run_end", DateTime(timezone=True)),
    Column("target", String(200)),
    Column("target_grade", String(200)),
    Column("target_gender", String(40)),
    Column("target_department", Text),
    Column("place", String(300)),
    Column("summary", Text),
    Column("cover_url", String(500)),
    Column("poster_urls", Json, nullable=False),
    Column("hashtags", Json, nullable=False),
    Column("tags", Json, nullable=False),
    Column("detail_at", DateTime(timezone=True)),
    Column("synced_at", DateTime(timezone=True), nullable=False),
)

saved_program = Table(
    "saved_program",
    metadata,
    Column("student_id", String(20), ForeignKey("student.id", ondelete="CASCADE"), primary_key=True),
    Column("program_id", Integer, ForeignKey("program.id", ondelete="CASCADE"), primary_key=True),
    Column("created_at", DateTime(timezone=True), nullable=False),
)


# 선배 로드맵: 학생이 공개 설정에서 켠 로드맵. 학생당 1행이고, 공개를 끄면 data를 비운다.
# 이 표만 예외로 이수 과목(이름, 이수구분, 학점)을 담는다. 성적은 학생이 "과목별 성적"을 켰을 때만 담는다.
# 이름과 학번은 담지 않는다. 밖에는 id로만 가리킨다.
shared_roadmap = Table(
    "shared_roadmap",
    metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("student_id", String(20), ForeignKey("student.id", ondelete="CASCADE"), unique=True, nullable=False),
    Column("public", Boolean, nullable=False, default=False),
    Column("outcome", String(10), nullable=False),  # 재학 중 | 취업 | 진학 | 기타
    Column("career", Json, nullable=False),
    Column("show", Json, nullable=False),
    Column("data", Json, nullable=False),
    Column("year", Integer, nullable=False),  # 공개 내용을 마지막으로 만든 때의 학년·학기
    Column("term", Integer, nullable=False),
    Column("published_at", DateTime(timezone=True)),
    Column("updated_at", DateTime(timezone=True), nullable=False),
)

# 선배 로드맵 저장함과 좋아요. 선배가 공개를 끄면 함께 지운다.
roadmap_save = Table(
    "roadmap_save",
    metadata,
    Column("student_id", String(20), ForeignKey("student.id", ondelete="CASCADE"), primary_key=True),
    Column("shared_id", Integer, ForeignKey("shared_roadmap.id", ondelete="CASCADE"), primary_key=True),
    Column("created_at", DateTime(timezone=True), nullable=False, index=True),
)

roadmap_like = Table(
    "roadmap_like",
    metadata,
    Column("student_id", String(20), ForeignKey("student.id", ondelete="CASCADE"), primary_key=True),
    Column("shared_id", Integer, ForeignKey("shared_roadmap.id", ondelete="CASCADE"), primary_key=True),
    Column("created_at", DateTime(timezone=True), nullable=False),
)

# 정해진 시각에 도는 작업의 실행 기록. (이름, 회차)가 같은 줄은 하나만 들어가므로,
# 백엔드가 여러 개 떠 있어도 한 회차는 한 번만 돈다.
job_run = Table(
    "job_run",
    metadata,
    Column("name", String(40), primary_key=True),  # 예: programs
    Column("slot", String(32), primary_key=True),  # 돌기로 한 시각 (한국 시간 ISO)
    Column("started_at", DateTime(timezone=True), nullable=False),
    Column("finished_at", DateTime(timezone=True)),
    Column("status", String(20), nullable=False),  # running | ok | failed
    Column("detail", Text),
)


def make_engine(url: str | None = None) -> Engine:
    url = url or database_url()
    if url.startswith("sqlite"):
        # 메모리 SQLite는 연결마다 DB가 따로 생기므로 연결 하나를 같이 쓴다 (테스트용).
        return create_engine(url, connect_args={"check_same_thread": False}, poolclass=StaticPool)
    return create_engine(url, pool_pre_ping=True)
