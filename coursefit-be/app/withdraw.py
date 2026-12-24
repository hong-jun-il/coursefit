"""탈퇴: 학생의 데이터를 모두 지운다.

학생 행을 지우면 온보딩 답, 로드맵, 담은 비교과, 공개한 로드맵, 커뮤니티 글, 좋아요, 시간표, 채팅방이 함께 지워진다.
외래 키로 지워지지 않는 것은 여기서 따로 지운다.
- 사진 파일. 지우지 못한 것은 기록을 남겨 정리 작업(app/clean_photos.py)이 다시 지운다
- 다른 학생의 답글이 달린 내 댓글. 답글까지 사라지지 않게 자리만 남기고, 내용과 학번을 지운다
- 나를 신고한 기록과 관리자가 처리한 기록의 학번과 글·대화 내용. 사유와 때만 남는다
- 다른 기기에 남은 로그인 세션 (이름, 이수 과목, 성적이 들어 있다)
"""

from datetime import UTC, datetime

from sqlalchemy import delete, or_, select, update
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.engine import Connection
from sqlalchemy.orm import aliased

from app import chat, clean_photos, db
from app.hub import hub
from app.sessions import sessions
from app.store import store

POST, PHOTO, COMMENT, REPORT = db.community_post, db.community_photo, db.community_comment, db.community_report
PROFILE, STUDENT, REVIEW = db.community_profile, db.student, db.community_review

# 탈퇴한 학생이 남긴 댓글 자리의 주인. 개인정보가 없는 빈 학생이고, 이 값으로는 로그인할 수 없다
GONE = "withdrawn"


def withdraw(student_id: str) -> None:
    """학생의 데이터를 모두 지운다. DB는 한 번에 지워지고, 중간에 실패하면 아무것도 지워지지 않는다."""
    with store.engine.begin() as conn:
        conn.execute(select(STUDENT.c.id).where(STUDENT.c.id == student_id).with_for_update())
        photo_ids = _detach_photos(conn, student_id)
        emptied = _leave_comment_places(conn, student_id)
        conn.execute(
            update(REPORT).where(REPORT.c.author_id == student_id).values(author_id=GONE, snapshot="", detail=None)
        )
        conn.execute(update(REVIEW).where(REVIEW.c.author_id == student_id).values(author_id=None, title=""))
        chats = chat.forget(conn, student_id, GONE)
        conn.execute(delete(STUDENT).where(STUDENT.c.id == student_id))
        _drop_empty_places(conn, emptied)
    for other_id, room_id in chats:  # 상대가 보고 있던 화면에서도 채팅방이 사라진다
        hub.tell(other_id, {"type": "room", "room": room_id})
    sessions.drop_student(student_id)
    clean_photos.remove(photo_ids)


def remove_old_demos() -> None:
    """오래된 데모 학생을 지운다. 새 데모 학생이 들어올 때마다 부른다 (app/demo.py)."""
    for student_id in store.old_demos():
        withdraw(student_id)


def _detach_photos(conn: Connection, student_id: str) -> list[str]:
    """내 사진을 글에서 떼고 보이지 않게 한 뒤 번호를 돌려준다. 프로필 사진도 같은 목록에 넣는다."""
    now = datetime.now(UTC)
    posts = select(POST.c.id).where(POST.c.student_id == student_id)
    mine = or_(PHOTO.c.student_id == student_id, PHOTO.c.post_id.in_(posts))
    changed = update(PHOTO).where(mine).values(post_id=None, student_id=None, position=-1).returning(PHOTO.c.id)
    ids = list(conn.execute(changed).scalars())
    avatar = conn.execute(select(PROFILE.c.avatar).where(PROFILE.c.student_id == student_id)).scalar()
    if avatar:
        # 프로필 사진은 기록이 따로 없다. 파일을 지우지 못했을 때 정리 작업이 찾을 수 있게 적어 둔다
        values = {"id": avatar, "position": -1, "width": 0, "height": 0, "created_at": now}
        conn.execute(pg_insert(PHOTO).values(**values).on_conflict_do_nothing())
        ids.append(avatar)
    return ids


def _leave_comment_places(conn: Connection, student_id: str) -> list[int]:
    """다른 학생의 답글이 달린 내 댓글을 빈 자리로 바꾼다. 내가 답글을 단 댓글의 번호를 돌려준다."""
    reply = aliased(COMMENT)
    answered = select(reply.c.parent_id).where(reply.c.student_id != student_id, reply.c.parent_id.is_not(None))
    places = list(
        conn.execute(
            select(COMMENT.c.id).where(COMMENT.c.student_id == student_id, COMMENT.c.id.in_(answered))
        ).scalars()
    )
    if places:
        _ensure_gone(conn)
        values = {"student_id": GONE, "body": "", "anonymous": False, "deleted_at": datetime.now(UTC)}
        conn.execute(update(COMMENT).where(COMMENT.c.id.in_(places)).values(**values))
    parents = select(COMMENT.c.parent_id).where(COMMENT.c.student_id == student_id, COMMENT.c.parent_id.is_not(None))
    return list(conn.execute(parents.distinct()).scalars())


def _drop_empty_places(conn: Connection, comment_ids: list[int]) -> None:
    """지운 댓글의 자리 중 내 답글이 사라져 답글이 하나도 남지 않은 것을 지운다.

    관리자가 숨긴 댓글은 내용이 남아 있고 되돌릴 수 있어야 하므로 두고, 30일 뒤에 정리 작업이 지운다.
    """
    reply = aliased(COMMENT)
    left = select(reply.c.id).where(reply.c.parent_id == COMMENT.c.id).exists()
    emptied = COMMENT.c.deleted_at.is_not(None) & (COMMENT.c.body == "")
    conn.execute(delete(COMMENT).where(COMMENT.c.id.in_(comment_ids), emptied, ~left))


def _ensure_gone(conn: Connection) -> None:
    values = {
        "id": GONE,
        "cohort": 0,
        "admission_unit_id": "",
        "year": 0,
        "program_type": "",
        "program_status": "",
        "created_at": datetime.now(UTC),
    }
    conn.execute(pg_insert(STUDENT).values(**values).on_conflict_do_nothing())
