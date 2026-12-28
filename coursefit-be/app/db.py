"""데이터베이스 연결과 테이블 정의. 학생 쪽 데이터만 DB에 둔다 (기준 데이터는 data/catalog의 파일).

학생이 직접 만든 것(온보딩 답, 로드맵, 담아 둔 비교과)과 그것을 매어 둘 학생 자리만 둔다.
종정시에서 읽은 이름, 이수 과목, 성적은 DB에 넣지 않는다. 예외는 학생이 직접 공개한 선배 로드맵(shared_roadmap)이다.
"""

import os
from pathlib import Path

from dotenv import load_dotenv
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    MetaData,
    String,
    Table,
    Text,
    UniqueConstraint,
    create_engine,
    false,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.engine import URL, Engine

from app import config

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
# JSON 칼럼은 PostgreSQL의 JSONB로 저장한다.
Json = JSONB()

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
    # explore(탐색) | main(대표) | spare(대표가 아닌 확정 로드맵) | past(지난 활동 기록, 학생당 1행)
    Column("kind", String(20), nullable=False),
    Column("data", Json, nullable=False),
)


# 비교과 프로그램. 백엔드의 예약 수집(app/scheduler.py)이 스마트자기관리시스템에서 읽어 넣는다.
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

# 선배 로드맵 저장함. 선배가 공개를 끄면 함께 지운다.
roadmap_save = Table(
    "roadmap_save",
    metadata,
    Column("student_id", String(20), ForeignKey("student.id", ondelete="CASCADE"), primary_key=True),
    Column("shared_id", Integer, ForeignKey("shared_roadmap.id", ondelete="CASCADE"), primary_key=True),
    Column("created_at", DateTime(timezone=True), nullable=False, index=True),
)

# --- 커뮤니티 ---
# 글과 댓글에는 쓴 학생의 학번이 있지만 밖으로는 보내지 않는다. 화면에는 입학 연도(24학번)만 나간다.
community_post = Table(
    "community_post",
    metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("student_id", String(20), ForeignKey("student.id", ondelete="CASCADE"), index=True, nullable=False),
    Column("track_id", String(40), index=True, nullable=False),
    Column("title", String(60), nullable=False),
    Column("body", Text, nullable=False),
    Column("created_at", DateTime(timezone=True), index=True, nullable=False),
    Column("seen_at", DateTime(timezone=True), nullable=False),  # 글쓴이가 마지막으로 본 때. "새 댓글"을 가린다
    # 익명으로 쓴 글. 닉네임 대신 "익명"이 보인다. 이 글에 글쓴이가 단 댓글도 익명이다
    Column("anonymous", Boolean, nullable=False, default=False, server_default=false()),
    # 신고된 글을 지우면 바로 없애지 않고 이 시각만 적는다. 30일 뒤 정리 작업이 지운다
    Column("deleted_at", DateTime(timezone=True)),
)

# 커뮤니티에 보이는 이름. 처음 글이나 댓글을 쓸 때 정하고, 30일에 한 번 바꿀 수 있다.
# 대소문자만 다른 닉네임은 같은 것으로 본다.
community_profile = Table(
    "community_profile",
    metadata,
    Column("student_id", String(20), ForeignKey("student.id", ondelete="CASCADE"), primary_key=True),
    Column("nickname", String(10), nullable=False),
    # 학생이 마지막으로 바꾼 때. 자동으로 받은 이름을 아직 안 바꿨으면 비어 있다 (바로 바꿀 수 있다)
    Column("changed_at", DateTime(timezone=True)),
    # 프로필 사진의 파일 이름 (사진을 두는 곳은 글 사진과 같다). 비어 있으면 상상부기를 보여준다
    Column("avatar", String(32)),
)
Index("community_profile_nickname_key", func.lower(community_profile.c.nickname), unique=True)

community_photo = Table(
    "community_photo",
    metadata,
    Column("id", String(32), primary_key=True),  # 추측할 수 없는 무작위 이름. 파일 이름이기도 하다
    Column("student_id", String(20), ForeignKey("student.id", ondelete="SET NULL")),
    # 비어 있으면 어느 글에도 붙지 않은 사진이다. 하루가 지나면 정리 작업이 지운다
    Column("post_id", Integer, ForeignKey("community_post.id", ondelete="SET NULL"), index=True),
    Column("position", Integer, nullable=False, default=0),
    Column("width", Integer, nullable=False),
    Column("height", Integer, nullable=False),
    Column("created_at", DateTime(timezone=True), nullable=False),
)

community_comment = Table(
    "community_comment",
    metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("post_id", Integer, ForeignKey("community_post.id", ondelete="CASCADE"), index=True, nullable=False),
    Column("parent_id", Integer, ForeignKey("community_comment.id", ondelete="CASCADE"), index=True),  # 답글일 때
    Column("student_id", String(20), ForeignKey("student.id", ondelete="CASCADE"), index=True, nullable=False),
    Column("body", String(1000), nullable=False),
    # 익명으로 단 댓글. 닉네임과 프로필 사진 대신 "익명"과 상상부기가 보인다
    Column("anonymous", Boolean, nullable=False, default=False, server_default=false()),
    Column("created_at", DateTime(timezone=True), nullable=False),
    Column("deleted_at", DateTime(timezone=True)),  # 답글이 달린 댓글을 지우면 자리만 남긴다
)

community_post_like = Table(
    "community_post_like",
    metadata,
    Column("student_id", String(20), ForeignKey("student.id", ondelete="CASCADE"), primary_key=True),
    Column("post_id", Integer, ForeignKey("community_post.id", ondelete="CASCADE"), primary_key=True, index=True),
    Column("created_at", DateTime(timezone=True), nullable=False),
)

# 북마크. 본인만 보고, 글쓴이에게도 수를 알리지 않는다. 인기글에도 세지 않는다
community_post_bookmark = Table(
    "community_post_bookmark",
    metadata,
    Column("student_id", String(20), ForeignKey("student.id", ondelete="CASCADE"), primary_key=True),
    Column("post_id", Integer, ForeignKey("community_post.id", ondelete="CASCADE"), primary_key=True, index=True),
    Column("created_at", DateTime(timezone=True), nullable=False),
)

community_comment_like = Table(
    "community_comment_like",
    metadata,
    Column("student_id", String(20), ForeignKey("student.id", ondelete="CASCADE"), primary_key=True),
    Column("comment_id", Integer, ForeignKey("community_comment.id", ondelete="CASCADE"), primary_key=True, index=True),
)

# 신고. 글이나 댓글이 지워져도 남도록 신고한 때의 내용을 함께 적어 둔다. 숨긴 글을 30일 뒤에 정말로 지울 때 비운다.
community_report = Table(
    "community_report",
    metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("student_id", String(20), ForeignKey("student.id", ondelete="CASCADE"), nullable=False),  # 신고한 학생
    Column("kind", String(10), nullable=False),  # post | comment
    Column("target_id", Integer, nullable=False),
    Column("author_id", String(20), nullable=False),  # 신고당한 글을 쓴 학생
    Column("reason", String(20), nullable=False),
    Column("detail", String(200)),
    Column("snapshot", Text, nullable=False),
    Column("created_at", DateTime(timezone=True), nullable=False),
    UniqueConstraint("student_id", "kind", "target_id"),  # 같은 것을 두 번 신고하지 않는다
)

# --- 채팅 ---
# 선배 로드맵에서 시작하는 1:1 채팅방. 로드맵을 공개한 쪽이 선배(senior), 먼저 말을 건 쪽이 후배(junior)다.
# 학번은 이 표에만 있고 밖으로는 보내지 않는다. 메시지에는 어느 쪽이 보냈는지만 적는다.
chat_room = Table(
    "chat_room",
    metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("senior_id", String(20), ForeignKey("student.id", ondelete="CASCADE"), nullable=False),
    Column("junior_id", String(20), ForeignKey("student.id", ondelete="CASCADE"), index=True, nullable=False),
    Column("created_at", DateTime(timezone=True), nullable=False),
    # 어느 메시지까지 읽었는지 (chat_message.id)
    Column("senior_read", Integer, nullable=False, default=0),
    Column("junior_read", Integer, nullable=False, default=0),
    # 채팅방을 나갔을 때의 마지막 메시지. 이 번호까지는 그 학생에게 보이지 않는다
    Column("senior_left", Integer, nullable=False, default=0),
    Column("junior_left", Integer, nullable=False, default=0),
    # 그 학생이 상대를 차단한 때. 한쪽이라도 차단하면 서로 보낼 수 없다
    Column("senior_blocked_at", DateTime(timezone=True)),
    Column("junior_blocked_at", DateTime(timezone=True)),
    UniqueConstraint("senior_id", "junior_id"),
)

chat_message = Table(
    "chat_message",
    metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("room_id", Integer, ForeignKey("chat_room.id", ondelete="CASCADE"), nullable=False),
    Column("side", String(6), nullable=False),  # 보낸 쪽: senior | junior
    Column("text", String(1000), nullable=False),
    # 보낸 화면이 붙인 이름. 연결이 끊겨 같은 메시지를 다시 보내도 한 번만 들어간다
    Column("key", String(36), nullable=False),
    Column("created_at", DateTime(timezone=True), nullable=False),
    UniqueConstraint("room_id", "side", "key"),
)
Index("chat_message_room_id_id", chat_message.c.room_id, chat_message.c.id)

# 채팅 신고. 채팅방이 사라져도 남도록 신고한 때의 대화를 함께 적어 둔다.
chat_report = Table(
    "chat_report",
    metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("student_id", String(20), ForeignKey("student.id", ondelete="CASCADE"), nullable=False),  # 신고한 학생
    Column("room_id", Integer, nullable=False),
    Column("last_id", Integer, nullable=False),  # 신고한 때의 마지막 메시지
    Column("author_id", String(20), nullable=False),  # 신고당한 학생
    Column("reason", String(20), nullable=False),
    Column("detail", String(200)),
    Column("snapshot", Text, nullable=False),
    Column("created_at", DateTime(timezone=True), nullable=False),
    UniqueConstraint("student_id", "room_id", "last_id"),  # 그 뒤로 오간 말이 없으면 두 번 신고하지 않는다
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
    Column("status", String(20), nullable=False),  # running | ok | failed | blocked(학교가 막음)
    Column("detail", Text),
)


# --- 시간표 ---
# 개설 강의. 한 학기의 분반 하나가 한 행이다 (app/lectures.py). 학기는 "2026-2"처럼 쓴다.
# 학교 목록에서 빠진 분반(폐강 등)은 지우지 않고 closed_at을 적는다. 학생의 시간표에서 말없이 사라지면 안 되기 때문이다.
lecture = Table(
    "lecture",
    metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("term", String(6), nullable=False),
    Column("code", String(20), nullable=False),  # 과목코드
    Column("section", String(4), nullable=False),  # 분반
    Column("name", String(200), nullable=False),
    Column("day_night", String(2), nullable=False),  # 주 | 야 | 합
    Column("method", String(10), nullable=False),  # 대면수업 | BL | 온라인100%
    Column("professor", String(200), nullable=False),
    Column("online_hours", Float, nullable=False),
    # [{"day": 0(월)~6(일), "start": 분, "end": 분, "place"}]
    # 비어 있는데 온라인100%가 아니면 시간이 정해지지 않은 분반이다
    Column("times", Json, nullable=False),
    Column("grade_limit", Integer),
    Column("plan_code", String(40)),  # 강의계획서
    Column("remark", String(200)),
    Column("summer", Boolean, nullable=False),  # 상상더학기(여름방학) 분반
    Column("raw", Json, nullable=False),  # 학교에서 받은 그대로. 규칙을 고쳤을 때 다시 받지 않고 바꾸려고 둔다
    Column("synced_at", DateTime(timezone=True), nullable=False),
    Column("closed_at", DateTime(timezone=True)),
    UniqueConstraint("term", "code", "section"),
)

# 그 분반이 열린 트랙(학과). 같은 분반도 트랙에 따라 이수구분, 학년, 학점이 다르다.
lecture_unit = Table(
    "lecture_unit",
    metadata,
    Column("lecture_id", Integer, ForeignKey("lecture.id", ondelete="CASCADE"), primary_key=True),
    Column("major_code", String(10), primary_key=True),  # 종정시의 전공 코드
    Column("major_name", String(80), nullable=False),
    Column("unit_id", String(40), index=True),  # data/catalog/units.json의 units. 이름이 맞는 것이 없으면 비어 있다
    Column("category", String(10), nullable=False),  # 전필 | 전선 | 전기 | 교필 | …
    Column("grade", Integer, nullable=False),  # 0은 전학년
    Column("credits", Float, nullable=False),
)

# 학생의 학기별 시간표와, 학생이 직접 담은 분반. 종정시에서 읽은 수강 과목을 여기에 저절로 옮겨 넣지 않는다.
timetable = Table(
    "timetable",
    metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("student_id", String(20), ForeignKey("student.id", ondelete="CASCADE"), nullable=False),
    Column("term", String(6), nullable=False),
    Column("updated_at", DateTime(timezone=True), nullable=False),
    UniqueConstraint("student_id", "term"),
)

timetable_lecture = Table(
    "timetable_lecture",
    metadata,
    Column("timetable_id", Integer, ForeignKey("timetable.id", ondelete="CASCADE"), primary_key=True),
    Column("lecture_id", Integer, ForeignKey("lecture.id", ondelete="CASCADE"), primary_key=True),
)


# --- 관리자 ---
# 관리자 계정. 학생 계정과 따로 두고, 이메일로 로그인한다 (app/admin.py).
admin_account = Table(
    "admin_account",
    metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("email", String(200), unique=True, nullable=False),  # 소문자로 둔다
    Column("role", String(20), nullable=False),  # all(전체 관리자) | college(단과대 관리자) | community(커뮤니티 운영)
    Column("college", String(40)),  # 단과대 관리자가 맡은 단과대 (units.json의 college)
    # 되돌릴 수 없게 바꾼 비밀번호. 초대를 받고 아직 정하지 않았으면 비어 있다
    Column("password_hash", String(200)),
    # 비밀번호를 정하는 링크. 주소에 든 값은 남기지 않고 해시만 둔다. 한 번 쓰면 비운다
    Column("link_hash", String(64), unique=True),
    Column("link_until", DateTime(timezone=True)),
    Column("invited_at", DateTime(timezone=True), nullable=False),  # 마지막으로 링크를 만든 때
    Column("seen_at", DateTime(timezone=True)),  # 마지막으로 접속한 때
)

# 로그인을 잇달아 틀린 횟수. 없는 이메일도 똑같이 세서, 어떤 이메일이 관리자인지 드러나지 않게 한다.
admin_attempt = Table(
    "admin_attempt",
    metadata,
    Column("email", String(200), primary_key=True),
    Column("failures", Integer, nullable=False),
    Column("at", DateTime(timezone=True), nullable=False),  # 마지막으로 틀린 때
)

# 로그인한 관리자. 브라우저에 준 값은 남기지 않고 해시만 둔다.
admin_session = Table(
    "admin_session",
    metadata,
    Column("token_hash", String(64), primary_key=True),
    Column("admin_id", Integer, ForeignKey("admin_account.id", ondelete="CASCADE"), index=True, nullable=False),
    Column("until", DateTime(timezone=True), nullable=False),
)

# 신고를 처리한 기록 (app/moderation.py). 다시 처리하거나 되돌리면 줄을 더하고, 가장 최근 줄이 지금 상태다.
community_review = Table(
    "community_review",
    metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("kind", String(10), nullable=False),  # post | comment
    Column("target_id", Integer, nullable=False),
    Column("author_id", String(20), ForeignKey("student.id", ondelete="SET NULL"), index=True),  # 글을 쓴 학생
    # 익명으로 쓴 것인지. 익명 글은 닉네임이 보이는 글과 이어지지 않게 따로 센다
    Column("anonymous", Boolean, nullable=False),
    Column("result", String(10), nullable=False),  # removed(삭제) | kept(이상 없음) | restored(복구)
    Column("reason", String(20), nullable=False),
    Column("title", Text, nullable=False),  # 목록에 보일 글의 제목이나 댓글의 내용
    Column("admin_name", String(40), nullable=False),
    Column("created_at", DateTime(timezone=True), index=True, nullable=False),
    Index("community_review_target", "kind", "target_id"),
)

# 관리자가 고친 기준 (app/standards.py). 여기에 없는 것은 data/catalog의 파일 값을 쓴다.
standard = Table(
    "standard",
    metadata,
    # graduation(학번별 졸업요건) | certification(트랙 졸업 인증) | curriculum(학년·학기별 추천 과목)
    Column("kind", String(20), primary_key=True),
    Column("key", String(60), primary_key=True),  # 시작 학번 | 트랙 | "트랙:학번"
    Column("active", JSONB(none_as_null=True)),  # 학생에게 적용 중인 값. 적용한 적이 없으면 비어 있다
    Column("draft", JSONB(none_as_null=True)),  # 임시 저장한 값
    # 저장할 때마다 1씩 는다. 두 관리자가 서로의 것을 덮어쓰지 않게 하고, 백엔드가 바뀐 것을 알아채는 데 쓴다
    Column("version", Integer, nullable=False),
)

# 기준을 바꾼 이력. data는 그때 적용한 값이라, 이 값으로 되돌릴 수 있다.
standard_log = Table(
    "standard_log",
    metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("kind", String(20), nullable=False),
    Column("key", String(60), nullable=False),
    Column("changes", Json, nullable=False),  # [{"name": 바뀐 것, "note": 어떻게}]
    Column("data", Json, nullable=False),
    Column("admin_name", String(40), nullable=False),
    Column("created_at", DateTime(timezone=True), nullable=False),
    Index("standard_log_target", "kind", "key"),
)


def make_engine(url: str | None = None) -> Engine:
    """DB 엔진. 프로세스마다 연결을 DB_POOL_SIZE개 들고 있고, 몰리면 DB_MAX_OVERFLOW개까지 더 연다.

    기본값은 고정 풀(상시 5, 임시 0)이다. 백엔드 파드 수 × (두 값의 합)이 PostgreSQL의
    max_connections(기본 100)를 넘지 않게 잡는다.
    """
    url = url or database_url()
    return create_engine(
        url,
        pool_pre_ping=True,
        pool_size=config.db_pool_size(),
        max_overflow=config.db_max_overflow(),
    )
