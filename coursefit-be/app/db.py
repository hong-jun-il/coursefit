"""데이터베이스 연결과 테이블 정의. 학생 쪽 데이터만 DB에 둔다 (기준 데이터는 data/catalog의 파일).

테이블은 온보딩_데이터구조.md의 B(학생), C(온보딩) 묶음을 따른다.
"""

import os

from sqlalchemy import (
    JSON,
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    MetaData,
    String,
    Table,
    create_engine,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.engine import Engine
from sqlalchemy.pool import StaticPool

# docker compose의 PostgreSQL 기본 주소. 다른 곳에 붙을 때는 환경 변수로 바꾼다.
DEFAULT_URL = "postgresql+psycopg://coursefit:coursefit@localhost:5432/coursefit"

metadata = MetaData()
# PostgreSQL에서는 JSONB, 테스트용 SQLite에서는 일반 JSON으로 저장한다.
Json = JSON().with_variant(JSONB(), "postgresql")

student = Table(
    "student",
    metadata,
    Column("id", String(20), primary_key=True),  # 학번
    Column("password_hash", String(64)),
    Column("name", String(50), nullable=False),
    Column("cohort", Integer, nullable=False),  # 입학년도
    Column("admission_unit_id", String(80), nullable=False),
    Column("day_night", String(10), nullable=False),
    Column("year", Integer, nullable=False),
    Column("term", Integer, nullable=False),
    Column("calendar_year", Integer, nullable=False),
    Column("calendar_term", Integer, nullable=False),
    Column("points", Integer, nullable=False, default=0),
    Column("program_type", String(20), nullable=False),
    Column("track1_id", String(40)),
    Column("track2_id", String(40)),
    Column("program_status", String(20), nullable=False),
    Column("activities", Json, nullable=False),
    Column("certified_slots", Json, nullable=False, server_default="[]"),  # 졸업 인증을 통과한 트랙
)

taken_course = Table(
    "taken_course",
    metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("student_id", String(20), ForeignKey("student.id", ondelete="CASCADE"), index=True, nullable=False),
    Column("code", String(20)),
    Column("name", String(100), nullable=False),
    Column("credits", Float, nullable=False),
    Column("grade", String(4)),
    Column("category", String(10), nullable=False),  # 종합정보시스템의 이수구분
    Column("slot", Integer),  # 귀속 트랙 (1, 2)
    Column("liberal_group", String(20)),
    Column("liberal_area", String(40)),
    Column("taken_year", Integer, nullable=False),
    Column("taken_term", Integer, nullable=False),
    Column("state", String(20), nullable=False),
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


def make_engine(url: str | None = None) -> Engine:
    url = url or os.environ.get("DATABASE_URL", DEFAULT_URL)
    if url.startswith("sqlite"):
        # 메모리 SQLite는 연결마다 DB가 따로 생기므로 연결 하나를 같이 쓴다 (테스트용).
        return create_engine(url, connect_args={"check_same_thread": False}, poolclass=StaticPool)
    return create_engine(url, pool_pre_ping=True)
