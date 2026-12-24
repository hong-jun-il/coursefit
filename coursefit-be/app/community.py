"""커뮤니티의 글, 댓글, 사진, 좋아요, 북마크, 신고, 닉네임을 DB에서 읽고 쓴다."""

from collections.abc import Sequence
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import ColumnElement, delete, exists, func, insert, select, update
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.engine import Connection
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import aliased

from app import db, nicknames
from app.demo import visible
from app.store import KST, store

POST, PHOTO, COMMENT, REPORT = db.community_post, db.community_photo, db.community_comment, db.community_report
POST_LIKE, COMMENT_LIKE = db.community_post_like, db.community_comment_like
BOOKMARK = db.community_post_bookmark
PROFILE, REVIEW = db.community_profile, db.community_review

PHOTOS_MAX = 5
# 인기글: 매일 오전 10시에 바뀐다. 그때까지 7일 안에 쓴 글 중, 다른 학생의 좋아요를 5개 이상 받은 셋까지
POPULAR_HOUR, POPULAR_DAYS, POPULAR_LIKES, POPULAR_COUNT = 10, 7, 5, 3
UNUSED_KEEP = timedelta(days=1)  # 글에 붙지 않은 사진을 두는 기간
REPORTED_KEEP = timedelta(days=30)  # 지운 글이라도 신고됐으면 두는 기간
NICKNAME_EVERY = timedelta(days=30)  # 닉네임을 다시 바꿀 수 있기까지


class PhotoError(Exception):
    """붙일 수 없는 사진이다 (남의 것, 다른 글의 것, 지워진 것)."""


class NicknameTaken(Exception):
    """다른 학생이 쓰고 있는 닉네임이다."""


class NicknameTooSoon(Exception):
    """닉네임을 바꾼 지 30일이 지나지 않았다."""

    def __init__(self, at: datetime) -> None:
        super().__init__(at)
        self.at = at  # 이때부터 바꿀 수 있다


def _now() -> datetime:
    return datetime.now(UTC)


# ---------- 글 ----------
# 목록에 보일 첫 사진과 사진 수. position이 0보다 작은 사진은 글에서 뺀 것이다
_shown = (PHOTO.c.post_id == POST.c.id) & (PHOTO.c.position >= 0)
_photo = select(PHOTO.c.id).where(_shown).order_by(PHOTO.c.position).limit(1).correlate(POST).scalar_subquery()
_photos = select(func.count()).where(_shown).correlate(POST).scalar_subquery()


def _posts(viewer: str) -> Any:
    """viewer에게 보이는 글과 그 글을 쓴 학생의 입학 연도와 닉네임, 댓글 수, 좋아요 수, 첫 사진과 사진 수.

    지운 글은 빠진다. 데모 학생의 글, 댓글, 좋아요는 데모 학생에게만 보이고 세어진다 (app/demo.py).
    """
    comments = (COMMENT.c.post_id == POST.c.id) & COMMENT.c.deleted_at.is_(None) & visible(COMMENT.c.student_id, viewer)
    likes = (POST_LIKE.c.post_id == POST.c.id) & visible(POST_LIKE.c.student_id, viewer)
    return (
        select(
            POST,
            db.student.c.cohort,
            PROFILE.c.nickname,
            PROFILE.c.avatar,
            select(func.count()).where(comments).correlate(POST).scalar_subquery().label("comments"),
            select(func.count()).where(likes).correlate(POST).scalar_subquery().label("likes"),
            _photo.label("photo_id"),
            _photos.label("photo_count"),
        )
        .join(db.student, db.student.c.id == POST.c.student_id)
        .outerjoin(PROFILE, PROFILE.c.student_id == POST.c.student_id)
        .where(POST.c.deleted_at.is_(None) & visible(POST.c.student_id, viewer))
    )


def _rows(query: Any) -> list[dict[str, Any]]:
    with store.engine.connect() as conn:
        return [dict(r) for r in conn.execute(query).mappings()]


def posts(viewer: str, tracks: Sequence[str] | None, before: int | None, limit: int) -> list[dict[str, Any]]:
    """최근 글. tracks가 None이면 모든 트랙. before를 주면 그 글보다 앞선 글."""
    query = _posts(viewer).order_by(POST.c.id.desc()).limit(limit)
    if tracks is not None:
        query = query.where(POST.c.track_id.in_(tracks))
    if before is not None:
        query = query.where(POST.c.id < before)
    return _rows(query)


def popular_at(now: datetime) -> datetime:
    """인기글이 마지막으로 바뀐 때: 가장 최근의 오전 10시 (한국 시간)."""
    today = now.astimezone(KST).replace(hour=POPULAR_HOUR, minute=0, second=0, microsecond=0)
    return today if today <= now else today - timedelta(days=1)


def popular(viewer: str, tracks: Sequence[str] | None) -> list[dict[str, Any]]:
    """인기글. 따로 저장하지 않고, 마지막 오전 10시 전에 누른 좋아요만 센다. 다음 10시까지 새 글이 끼어들지 않는다.

    자기 글에 누른 좋아요는 세지 않는다.
    """
    at = popular_at(_now())
    votes = (
        select(func.count())
        .where(
            (POST_LIKE.c.post_id == POST.c.id)
            & (POST_LIKE.c.student_id != POST.c.student_id)
            & (POST_LIKE.c.created_at < at)
            & visible(POST_LIKE.c.student_id, viewer)
        )
        .correlate(POST)
        .scalar_subquery()
    )
    query = (
        _posts(viewer)
        .where((POST.c.created_at >= at - timedelta(days=POPULAR_DAYS)) & (votes >= POPULAR_LIKES))
        .order_by(votes.desc(), POST.c.id.desc())
        .limit(POPULAR_COUNT)
    )
    if tracks is not None:
        query = query.where(POST.c.track_id.in_(tracks))
    return _rows(query)


def post(viewer: str, post_id: int) -> dict[str, Any] | None:
    rows = _rows(_posts(viewer).where(POST.c.id == post_id))
    return rows[0] if rows else None


def my_posts(student_id: str, tab: str) -> list[dict[str, Any]]:
    """내가 쓴 글(written), 댓글 단 글(commented), 좋아요한 글(liked), 북마크한 글(bookmarked).

    최근에 쓴 글부터 나온다. 북마크는 최근에 북마크한 글부터 나온다. new는 내 글에 달린 새 댓글이 있는지.
    """
    mine: ColumnElement[bool]
    if tab == "commented":
        mine = exists().where(
            (COMMENT.c.post_id == POST.c.id) & (COMMENT.c.student_id == student_id) & COMMENT.c.deleted_at.is_(None)
        )
    elif tab == "liked":
        mine = exists().where((POST_LIKE.c.post_id == POST.c.id) & (POST_LIKE.c.student_id == student_id))
    else:
        mine = POST.c.student_id == student_id
    fresh = exists().where(
        (COMMENT.c.post_id == POST.c.id)
        & (POST.c.student_id == student_id)
        & (COMMENT.c.student_id != student_id)
        & (COMMENT.c.created_at > POST.c.seen_at)
        & COMMENT.c.deleted_at.is_(None)
        & visible(COMMENT.c.student_id, student_id)
    )
    query = _posts(student_id).add_columns(fresh.label("new"))
    if tab == "bookmarked":
        kept = (BOOKMARK.c.post_id == POST.c.id) & (BOOKMARK.c.student_id == student_id)
        return _rows(query.join(BOOKMARK, kept).order_by(BOOKMARK.c.created_at.desc(), POST.c.id.desc()))
    return _rows(query.where(mine).order_by(POST.c.id.desc()))


def _attach(conn: Connection, student_id: str, post_id: int, photo_ids: Sequence[str]) -> list[str]:
    """글의 사진을 photo_ids로 맞춘다. 빠진 사진의 번호를 돌려준다."""
    ids = list(dict.fromkeys(photo_ids))
    usable = (
        PHOTO.c.id.in_(ids)
        & (PHOTO.c.student_id == student_id)
        & (PHOTO.c.post_id.is_(None) | (PHOTO.c.post_id == post_id))
    )
    # 줄을 잠가서, 같은 사진을 정리 작업이 동시에 지우지 않게 한다
    found = set(conn.execute(select(PHOTO.c.id).where(usable).with_for_update()).scalars())
    if len(ids) > PHOTOS_MAX or found != set(ids):
        raise PhotoError
    removed = list(
        conn.execute(
            update(PHOTO)
            .where((PHOTO.c.post_id == post_id) & PHOTO.c.id.not_in(ids))
            .values(post_id=None)
            .returning(PHOTO.c.id)
        ).scalars()
    )
    for position, photo_id in enumerate(ids):
        conn.execute(update(PHOTO).where(PHOTO.c.id == photo_id).values(post_id=post_id, position=position))
    return removed


def add_post(
    student_id: str, track_id: str, title: str, body: str, photo_ids: Sequence[str], anonymous: bool = False
) -> int:
    now = _now()
    with store.engine.begin() as conn:
        values = {"student_id": student_id, "track_id": track_id, "title": title, "body": body, "anonymous": anonymous}
        query = insert(POST).values(**values, created_at=now, seen_at=now).returning(POST.c.id)
        post_id = int(conn.execute(query).scalar_one())
        _attach(conn, student_id, post_id, photo_ids)
    return post_id


def edit_post(
    row: dict[str, Any], track_id: str, title: str, body: str, photo_ids: Sequence[str], anonymous: bool = False
) -> list[str]:
    """글을 고친다. 글에서 빠져 지워도 되는 사진의 번호를 돌려준다."""
    with store.engine.begin() as conn:
        values = {"track_id": track_id, "title": title, "body": body, "anonymous": anonymous}
        conn.execute(update(POST).where(POST.c.id == row["id"]).values(**values))
        removed = _attach(conn, row["student_id"], row["id"], photo_ids)
        # 신고된 글에서 뺀 사진은 증거라 바로 지우지 않는다. 글에 다시 붙여 두되 화면에는 안 보이게 자리를 음수로 둔다
        if removed and _reported(conn, row["id"]):
            conn.execute(update(PHOTO).where(PHOTO.c.id.in_(removed)).values(post_id=row["id"], position=-1))
            return []
    return removed


def _reported(conn: Connection, post_id: int) -> bool:
    query = select(REPORT.c.id).where((REPORT.c.kind == "post") & (REPORT.c.target_id == post_id)).limit(1)
    return conn.execute(query).first() is not None


def delete_post(post_id: int) -> list[str]:
    """글을 지운다. 바로 지워도 되는 사진의 번호를 돌려준다. 신고된 글은 30일 동안 숨겨만 둔다."""
    with store.engine.begin() as conn:
        if _reported(conn, post_id):
            conn.execute(update(POST).where(POST.c.id == post_id).values(deleted_at=_now()))
            return []
        ids = list(conn.execute(select(PHOTO.c.id).where(PHOTO.c.post_id == post_id)).scalars())
        conn.execute(delete(POST).where(POST.c.id == post_id))
    return ids


def mark_seen(post_id: int) -> None:
    with store.engine.begin() as conn:
        conn.execute(update(POST).where(POST.c.id == post_id).values(seen_at=_now()))


# ---------- 좋아요, 북마크 ----------
def set_post_like(student_id: str, post_id: int, on: bool) -> dict[str, Any]:
    with store.engine.begin() as conn:
        mine = (POST_LIKE.c.student_id == student_id) & (POST_LIKE.c.post_id == post_id)
        if on:
            values = {"student_id": student_id, "post_id": post_id, "created_at": _now()}
            conn.execute(pg_insert(POST_LIKE).values(**values).on_conflict_do_nothing())
        else:
            conn.execute(delete(POST_LIKE).where(mine))
        shown = (POST_LIKE.c.post_id == post_id) & visible(POST_LIKE.c.student_id, student_id)
        count = conn.execute(select(func.count()).where(shown)).scalar_one()
    return {"liked": on, "likes": count}


def liked_post(student_id: str, post_id: int) -> bool:
    query = select(POST_LIKE).where((POST_LIKE.c.student_id == student_id) & (POST_LIKE.c.post_id == post_id))
    return bool(_rows(query))


def set_bookmark(student_id: str, post_id: int, on: bool) -> None:
    with store.engine.begin() as conn:
        if on:
            values = {"student_id": student_id, "post_id": post_id, "created_at": _now()}
            conn.execute(pg_insert(BOOKMARK).values(**values).on_conflict_do_nothing())
        else:
            mine = (BOOKMARK.c.student_id == student_id) & (BOOKMARK.c.post_id == post_id)
            conn.execute(delete(BOOKMARK).where(mine))


def bookmarked_post(student_id: str, post_id: int) -> bool:
    query = select(BOOKMARK).where((BOOKMARK.c.student_id == student_id) & (BOOKMARK.c.post_id == post_id))
    return bool(_rows(query))


def set_comment_like(student_id: str, comment_id: int, on: bool) -> dict[str, Any]:
    with store.engine.begin() as conn:
        mine = (COMMENT_LIKE.c.student_id == student_id) & (COMMENT_LIKE.c.comment_id == comment_id)
        if on:
            values = {"student_id": student_id, "comment_id": comment_id}
            conn.execute(pg_insert(COMMENT_LIKE).values(**values).on_conflict_do_nothing())
        else:
            conn.execute(delete(COMMENT_LIKE).where(mine))
        shown = (COMMENT_LIKE.c.comment_id == comment_id) & visible(COMMENT_LIKE.c.student_id, student_id)
        count = conn.execute(select(func.count()).where(shown)).scalar_one()
    return {"liked": on, "likes": count}


# ---------- 댓글 ----------
def comments(post_id: int, student_id: str) -> list[dict[str, Any]]:
    """글의 댓글과 답글, 쓴 순서대로. 지운 댓글의 자리도 들어 있다.

    데모 학생의 댓글은 실제 학생에게 보이지 않는다. 다만 이렇게 나누기 전(2026-12-22 전)에 실제 학생이 답글을 달았으면,
    지운 댓글처럼 자리만 남긴다.
    """
    likes = (COMMENT_LIKE.c.comment_id == COMMENT.c.id) & visible(COMMENT_LIKE.c.student_id, student_id)
    count = select(func.count()).where(likes).correlate(COMMENT).scalar_subquery()
    liked = exists().where((COMMENT_LIKE.c.comment_id == COMMENT.c.id) & (COMMENT_LIKE.c.student_id == student_id))
    rows = _rows(
        select(
            COMMENT,
            db.student.c.cohort,
            PROFILE.c.nickname,
            PROFILE.c.avatar,
            count.label("likes"),
            liked.label("liked"),
            visible(COMMENT.c.student_id, student_id).label("shown"),
        )
        .join(db.student, db.student.c.id == COMMENT.c.student_id)
        .outerjoin(PROFILE, PROFILE.c.student_id == COMMENT.c.student_id)
        .where(COMMENT.c.post_id == post_id)
        .order_by(COMMENT.c.id)
    )
    answered = {r["parent_id"] for r in rows if r["shown"] and r["deleted_at"] is None}
    places = [r if r["shown"] else {**r, "body": "", "deleted_at": r["created_at"]} for r in rows]
    return [r for r in places if r["deleted_at"] is None or r["id"] in answered]


def comment(viewer: str, comment_id: int) -> dict[str, Any] | None:
    """viewer에게 보이는 댓글 하나. 지운 댓글과 지운 글의 댓글은 없는 것으로 본다."""
    rows = _rows(
        select(COMMENT)
        .join(POST, POST.c.id == COMMENT.c.post_id)
        .where((COMMENT.c.id == comment_id) & COMMENT.c.deleted_at.is_(None) & POST.c.deleted_at.is_(None))
        .where(visible(COMMENT.c.student_id, viewer))
    )
    return rows[0] if rows else None


def add_comment(student_id: str, post_id: int, parent_id: int | None, body: str, anonymous: bool = False) -> int:
    with store.engine.begin() as conn:
        values = {
            "student_id": student_id,
            "post_id": post_id,
            "parent_id": parent_id,
            "body": body,
            "anonymous": anonymous,
        }
        query = insert(COMMENT).values(**values, created_at=_now()).returning(COMMENT.c.id)
        return int(conn.execute(query).scalar_one())


def edit_comment(comment_id: int, body: str) -> None:
    with store.engine.begin() as conn:
        conn.execute(update(COMMENT).where(COMMENT.c.id == comment_id).values(body=body))


def delete_comment(row: dict[str, Any]) -> None:
    """댓글을 지운다. 답글이 달렸으면 자리만 남기고, 마지막 답글을 지우면 남겨 둔 자리도 함께 지운다.

    관리자가 숨긴 댓글은 내용이 남아 있다. 되돌릴 수 있어야 하므로 자리와 함께 지우지 않는다.
    """
    with store.engine.begin() as conn:
        # 답글을 다는 것과 겹치지 않게, 묶음의 맨 위 댓글을 잠근다
        top = row["parent_id"] or row["id"]
        conn.execute(select(COMMENT.c.id).where(COMMENT.c.id == top).with_for_update())

        def replies(comment_id: int) -> int:
            return conn.execute(select(func.count()).where(COMMENT.c.parent_id == comment_id)).scalar_one()

        if replies(row["id"]):
            # 자리만 남기므로 내용은 비운다
            conn.execute(update(COMMENT).where(COMMENT.c.id == row["id"]).values(deleted_at=_now(), body=""))
            return
        conn.execute(delete(COMMENT).where(COMMENT.c.id == row["id"]))
        if row["parent_id"] and not replies(row["parent_id"]):
            emptied = COMMENT.c.deleted_at.is_not(None) & (COMMENT.c.body == "")
            conn.execute(delete(COMMENT).where((COMMENT.c.id == row["parent_id"]) & emptied))


# ---------- 닉네임 ----------
def profile(student_id: str) -> dict[str, Any] | None:
    """내 닉네임과 마지막으로 바꾼 때(자동으로 받은 뒤 바꾼 적이 없으면 비어 있다). 아직 받지 않았으면 None."""
    rows = _rows(select(PROFILE).where(PROFILE.c.student_id == student_id))
    return rows[0] if rows else None


def ensure_nickname(student_id: str) -> dict[str, Any]:
    """닉네임이 없으면 "근엄한 날치" 같은 이름을 지어 준다. 처음 로그인할 때 부른다.

    거의 같은 때에 다른 학생이 같은 이름을 받으면 다른 조합으로 다시 뽑는다.
    """
    for _ in range(5):
        found = profile(student_id)
        if found is not None:
            return found
        used = select(func.lower(PROFILE.c.nickname).label("name")).where(PROFILE.c.nickname.in_(nicknames.ALL))
        taken = {row["name"] for row in _rows(used)}
        name = nicknames.pick(taken)
        with store.engine.begin() as conn:
            # 이 학생의 줄이 이미 있거나 이름이 겹치면 아무것도 하지 않고 다시 본다
            conn.execute(
                pg_insert(PROFILE)
                .values(student_id=student_id, nickname=name, changed_at=None)
                .on_conflict_do_nothing()
            )
    found = profile(student_id)
    if found is None:
        raise NicknameTaken
    return found


def nickname_taken(nickname: str, student_id: str) -> bool:
    """다른 학생이 쓰고 있는 닉네임인지. 대소문자는 가리지 않는다."""
    query = select(PROFILE.c.student_id).where(
        (func.lower(PROFILE.c.nickname) == nickname.lower()) & (PROFILE.c.student_id != student_id)
    )
    return bool(_rows(query))


def set_nickname(student_id: str, nickname: str) -> dict[str, Any]:
    """닉네임을 정하거나 바꾼다. 자동으로 받은 이름은 바로 바꿀 수 있고, 한 번 바꾼 뒤로는 30일에 한 번 바꿀 수 있다.
    지금과 같으면 그대로 둔다."""
    now = _now()
    try:
        with store.engine.begin() as conn:
            # 같은 학생이 두 번 눌러도 30일 규칙을 한 번만 따지게 줄을 잠근다
            row = conn.execute(select(PROFILE).where(PROFILE.c.student_id == student_id).with_for_update()).first()
            if row is None:
                values = {"student_id": student_id, "nickname": nickname, "changed_at": now}
                conn.execute(insert(PROFILE).values(**values))
            elif row.nickname != nickname:
                if row.changed_at is not None and now < row.changed_at + NICKNAME_EVERY:
                    raise NicknameTooSoon(row.changed_at + NICKNAME_EVERY)
                mine = PROFILE.c.student_id == student_id
                conn.execute(update(PROFILE).where(mine).values(nickname=nickname, changed_at=now))
    except IntegrityError as error:
        raise NicknameTaken from error
    found = profile(student_id)
    assert found is not None
    return found


def set_avatar(student_id: str, avatar: str | None) -> str | None:
    """프로필 사진을 바꾸거나(None이면 상상부기로) 되돌린다. 전에 쓰던 사진의 파일 이름을 돌려준다."""
    ensure_nickname(student_id)
    with store.engine.begin() as conn:
        mine = PROFILE.c.student_id == student_id
        before = conn.execute(select(PROFILE.c.avatar).where(mine).with_for_update()).scalar_one()
        conn.execute(update(PROFILE).where(mine).values(avatar=avatar))
    return before


def avatar_visible(avatar: str) -> bool:
    """누군가 지금 프로필 사진으로 쓰고 있는지. 바꾸기 전의 사진은 파일이 남아 있어도 보여주지 않는다."""
    return bool(_rows(select(PROFILE.c.student_id).where(PROFILE.c.avatar == avatar)))


# ---------- 신고 ----------
def report(
    student_id: str, kind: str, target_id: int, author_id: str, reason: str, detail: str | None, snapshot: str
) -> None:
    """신고를 남긴다. 같은 것을 이미 신고했으면 그대로 둔다. 관리자가 처리한 뒤에 다시 신고하면 새로 적는다."""
    values = {
        "student_id": student_id,
        "kind": kind,
        "target_id": target_id,
        "author_id": author_id,
        "reason": reason,
        "detail": detail,
        "snapshot": snapshot,
        "created_at": _now(),
    }
    handled = (
        select(REVIEW.c.id)
        .where(
            (REVIEW.c.kind == kind) & (REVIEW.c.target_id == target_id) & (REVIEW.c.created_at >= REPORT.c.created_at)
        )
        .exists()
    )
    fresh = {key: values[key] for key in ("reason", "detail", "snapshot", "created_at")}
    query = pg_insert(REPORT).values(**values)
    with store.engine.begin() as conn:
        conn.execute(
            query.on_conflict_do_update(index_elements=["student_id", "kind", "target_id"], set_=fresh, where=handled)
        )


# ---------- 사진 ----------
def add_photo(photo_id: str, student_id: str, width: int, height: int) -> None:
    values = {"id": photo_id, "student_id": student_id, "width": width, "height": height}
    with store.engine.begin() as conn:
        conn.execute(insert(PHOTO).values(**values, position=0, created_at=_now()))


def unused_photos(student_id: str) -> int:
    """올리고 아직 글에 붙이지 않은 사진의 수."""
    query = select(func.count()).where((PHOTO.c.student_id == student_id) & PHOTO.c.post_id.is_(None))
    with store.engine.connect() as conn:
        return conn.execute(query).scalar_one()


def post_photos(post_id: int) -> list[dict[str, Any]]:
    query = select(PHOTO).where((PHOTO.c.post_id == post_id) & (PHOTO.c.position >= 0)).order_by(PHOTO.c.position)
    return _rows(query)


def photo_visible(photo_id: str) -> bool:
    """보여줘도 되는 사진인지. 지운 글의 사진은 파일이 남아 있어도 보여주지 않는다."""
    query = (
        select(PHOTO.c.id)
        .outerjoin(POST, POST.c.id == PHOTO.c.post_id)
        .where((PHOTO.c.id == photo_id) & (PHOTO.c.position >= 0) & POST.c.deleted_at.is_(None))
    )
    return bool(_rows(query))


def forget_photo(photo_id: str) -> None:
    """파일을 지운 사진의 기록을 지운다. 글에 붙은 사진은 지우지 않는다."""
    with store.engine.begin() as conn:
        conn.execute(delete(PHOTO).where((PHOTO.c.id == photo_id) & PHOTO.c.post_id.is_(None)))


def my_unused_photo(student_id: str, photo_id: str) -> bool:
    query = select(PHOTO.c.id).where(
        (PHOTO.c.id == photo_id) & (PHOTO.c.student_id == student_id) & PHOTO.c.post_id.is_(None)
    )
    return bool(_rows(query))


def purge_hidden_posts() -> int:
    """신고된 채 지운 지 30일이 지난 글을 정말로 지운다. 사진은 글에서 떨어져 다음 정리 때 지워진다.

    관리자가 숨긴 댓글도 30일이 지나면 내용을 지운다. 답글이 달렸으면 자리만 남긴다.
    신고와 처리 기록에 적어 둔 내용도 함께 비운다. 이유와 때는 남는다.
    """
    before = _now() - REPORTED_KEEP
    with store.engine.begin() as conn:
        posts = list(conn.execute(delete(POST).where(POST.c.deleted_at < before).returning(POST.c.id)).scalars())
        old = (COMMENT.c.deleted_at < before) & (COMMENT.c.body != "")
        reply = aliased(COMMENT)
        answered = select(reply.c.id).where(reply.c.parent_id == COMMENT.c.id).exists()
        gone = conn.execute(delete(COMMENT).where(old & ~answered).returning(COMMENT.c.id)).scalars()
        comments = [*gone, *conn.execute(update(COMMENT).where(old).values(body="").returning(COMMENT.c.id)).scalars()]
        for kind, ids in (("post", posts), ("comment", comments)):
            conn.execute(
                update(REPORT)
                .where((REPORT.c.kind == kind) & REPORT.c.target_id.in_(ids))
                .values(snapshot="", detail=None)
            )
            conn.execute(update(REVIEW).where((REVIEW.c.kind == kind) & REVIEW.c.target_id.in_(ids)).values(title=""))
    return len(posts)


def take_unused_photos() -> list[str]:
    """하루 넘게 어느 글에도 붙지 않은 사진의 번호."""
    query = select(PHOTO.c.id).where(PHOTO.c.post_id.is_(None) & (PHOTO.c.created_at < _now() - UNUSED_KEEP))
    with store.engine.connect() as conn:
        return list(conn.execute(query).scalars())
