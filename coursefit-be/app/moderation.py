"""관리자가 신고를 처리한다. 신고는 글이나 댓글마다 묶어서 본다.

- 처리 전: 마지막으로 처리한 뒤에 새 신고가 들어온 글과 댓글. 글쓴이가 먼저 지운 것은 빠진다.
- 삭제: 학생에게 보이지 않게 숨긴다. 30일 안에는 되돌릴 수 있고, 그 뒤에는 정리 작업이 정말로 지운다
  (app/clean_photos.py).
- 이상 없음: 그대로 둔다. 새 신고가 들어오면 다시 처리 전으로 온다.
- 방금 한 처리는 없던 것으로 할 수 있다 (undo). 처리 완료의 "복구"는 지운 글을 다시 보이게 하고 끝내는 것이다.

학번은 밖으로 보내지 않는다. 글쓴이는 커뮤니티에서 보이는 대로(닉네임, 익명 글이면 익명) 보여준다.
익명 글을 닉네임과 이을 수 있는 것도 보내지 않는다 (_nameless).
"""

from collections import Counter
from datetime import UTC, datetime, timedelta
from typing import Any, Literal

from sqlalchemy import delete, exists, func, insert, or_, select, update
from sqlalchemy.engine import Connection

from app import db
from app.community import REPORTED_KEEP
from app.store import store
from app.withdraw import GONE

POST, PHOTO, COMMENT, REPORT = db.community_post, db.community_photo, db.community_comment, db.community_report
REVIEW, PROFILE = db.community_review, db.community_profile

UNDO_KEEP = timedelta(minutes=10)  # 방금 한 처리를 없던 것으로 할 수 있는 시간
Kind = Literal["post", "comment"]
Target = tuple[str, int]


class NotPending(Exception):
    """이미 처리했거나 글쓴이가 지운 것이다."""


class NotRestorable(Exception):
    """지운 지 30일이 지났거나, 글쓴이가 탈퇴했거나, 지운 상태가 아니다."""


def _now() -> datetime:
    return datetime.now(UTC)


# ---------- 처리 전 ----------
def _pending() -> Any:
    """처리할 글과 댓글의 (종류, 번호)."""
    last = (
        select(REVIEW.c.kind, REVIEW.c.target_id, func.max(REVIEW.c.created_at).label("at"))
        .group_by(REVIEW.c.kind, REVIEW.c.target_id)
        .subquery()
    )
    post_shown = exists().where((POST.c.id == REPORT.c.target_id) & POST.c.deleted_at.is_(None))
    comment_shown = (
        select(COMMENT.c.id)
        .join(POST, POST.c.id == COMMENT.c.post_id)
        .where((COMMENT.c.id == REPORT.c.target_id) & COMMENT.c.deleted_at.is_(None) & POST.c.deleted_at.is_(None))
        .exists()
    )
    return (
        select(REPORT.c.kind, REPORT.c.target_id)
        .outerjoin(last, (last.c.kind == REPORT.c.kind) & (last.c.target_id == REPORT.c.target_id))
        .where(
            or_(last.c.at.is_(None), REPORT.c.created_at > last.c.at),
            or_((REPORT.c.kind == "post") & post_shown, (REPORT.c.kind == "comment") & comment_shown),
        )
        .distinct()
    )


def pending_count() -> int:
    with store.engine.connect() as conn:
        return conn.execute(select(func.count()).select_from(_pending().subquery())).scalar_one()


def pending() -> list[dict[str, Any]]:
    """처리할 글과 댓글. 최근에 신고된 것부터."""
    with store.engine.connect() as conn:
        targets = {(kind, target_id) for kind, target_id in conn.execute(_pending())}
        reports = _reports(conn, targets)
        texts = _texts(conn, targets)
    rows = [
        {
            "kind": kind,
            "id": target_id,
            "reason": _top_reason(found),
            "text": texts[kind, target_id],
            "count": len(found),
            "at": max(r["created_at"] for r in found),
        }
        for (kind, target_id), found in reports.items()
    ]
    return sorted(rows, key=lambda r: r["at"], reverse=True)


def _reports(conn: Connection, targets: set[Target]) -> dict[Target, list[dict[str, Any]]]:
    """글과 댓글마다 들어온 신고, 먼저 온 것부터."""
    ids = {target_id for _, target_id in targets}
    out: dict[Target, list[dict[str, Any]]] = {}
    query = select(REPORT).where(REPORT.c.target_id.in_(ids)).order_by(REPORT.c.created_at, REPORT.c.id)
    for row in conn.execute(query).mappings():
        key = (row["kind"], row["target_id"])
        if key in targets:
            out.setdefault(key, []).append(dict(row))
    return out


def _top_reason(reports: list[dict[str, Any]]) -> str:
    """가장 많은 신고 이유. 같으면 먼저 온 이유다."""
    return Counter(r["reason"] for r in reports).most_common(1)[0][0]


def _texts(conn: Connection, targets: set[Target]) -> dict[Target, str]:
    """목록에 보일 글: 글은 제목, 댓글은 내용."""
    posts = {i for kind, i in targets if kind == "post"}
    comments = {i for kind, i in targets if kind == "comment"}
    out: dict[Target, str] = {}
    for row in conn.execute(select(POST.c.id, POST.c.title).where(POST.c.id.in_(posts))):
        out["post", row.id] = row.title
    for row in conn.execute(select(COMMENT.c.id, COMMENT.c.body).where(COMMENT.c.id.in_(comments))):
        out["comment", row.id] = row.body
    return out


# ---------- 자세히 ----------
def _target(conn: Connection, kind: str, target_id: int, lock: bool = False) -> dict[str, Any] | None:
    """신고된 글이나 댓글 하나와, 댓글이면 그 댓글이 달린 글."""
    table = POST if kind == "post" else COMMENT
    query = select(table).where(table.c.id == target_id)
    row = conn.execute(query.with_for_update() if lock else query).mappings().first()
    if row is None:
        return None
    if kind == "post":
        return {**row, "post": row}
    return {**row, "post": conn.execute(select(POST).where(POST.c.id == row["post_id"])).mappings().one()}


def _nameless(row: dict[str, Any]) -> bool:
    """커뮤니티에서 닉네임이 보이지 않는 것인지. 익명 글에 글쓴이가 단 댓글도 그렇다."""
    writer = row["student_id"] == row["post"]["student_id"]
    return bool(row["anonymous"] or (writer and row["post"]["anonymous"]))


def detail(kind: Kind, target_id: int) -> dict[str, Any] | None:
    """처리할 때 볼 내용. 정말로 지워졌거나 신고되지 않은 것은 None."""
    with store.engine.connect() as conn:
        row = _target(conn, kind, target_id)
        reports = _reports(conn, {(kind, target_id)}).get((kind, target_id))
        if row is None or reports is None:
            return None
        # 신고된 뒤 글에서 뺀 사진(자리가 음수)도 함께 보여준다
        photos = conn.execute(
            select(PHOTO).where(PHOTO.c.post_id == (target_id if kind == "post" else -1)).order_by(PHOTO.c.position)
        ).mappings()
        writer = conn.execute(select(PROFILE.c.nickname).where(PROFILE.c.student_id == row["student_id"])).scalar()
        return {
            "kind": kind,
            "id": target_id,
            "track_id": row["post"]["track_id"],
            "created_at": row["created_at"],
            "title": row["title"] if kind == "post" else None,
            "body": row["body"],
            "photos": [dict(p) for p in photos],
            "post": {"title": row["post"]["title"], "body": row["post"]["body"]} if kind == "comment" else None,
            "before": _changed_since(kind, row, reports),
            "reasons": _by_reason(reports),
            "count": len(reports),
            "nickname": None if _nameless(row) else writer,
            # 익명이면 비워 둔다. 다른 글을 지울 때 이 수가 함께 바뀌면 누구의 글인지 드러난다
            "removed": None if _nameless(row) else _removed_count(conn, row["student_id"], (kind, target_id)),
        }


def _changed_since(kind: str, row: dict[str, Any], reports: list[dict[str, Any]]) -> str | None:
    """신고한 뒤 글쓴이가 내용을 고쳤으면, 마지막으로 신고한 때의 내용."""
    now = f"{row['title']}\n\n{row['body']}" if kind == "post" else row["body"]
    last = reports[-1]["snapshot"]
    return last if last != now else None


def _by_reason(reports: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """신고 이유마다 몇 명인지와, 직접 적은 까닭. 많은 것부터."""
    counts = Counter(r["reason"] for r in reports)
    return [
        {
            "reason": reason,
            "count": count,
            "details": [r["detail"] for r in reports if r["reason"] == reason and r["detail"]],
        }
        for reason, count in counts.most_common()
    ]


def _removed_count(conn: Connection, author_id: str, besides: Target) -> int:
    """닉네임을 보이고 쓴 글과 댓글 가운데 관리자가 지운 것의 수. 지금 보는 것과 복구한 것은 빼고 센다."""
    rows = conn.execute(
        select(REVIEW.c.kind, REVIEW.c.target_id, REVIEW.c.result)
        .where((REVIEW.c.author_id == author_id) & ~REVIEW.c.anonymous)
        .order_by(REVIEW.c.id)
    )
    state = {(kind, target_id): result for kind, target_id, result in rows}
    return sum(result == "removed" for key, result in state.items() if key != besides)


def photo_of_report(photo_id: str) -> bool:
    """신고된 글에 붙었던 사진인지. 관리자에게는 숨긴 글의 사진도 보여준다."""
    reported = select(REPORT.c.target_id).where(REPORT.c.kind == "post")
    query = select(PHOTO.c.id).where((PHOTO.c.id == photo_id) & PHOTO.c.post_id.in_(reported))
    with store.engine.connect() as conn:
        return conn.execute(query).first() is not None


# ---------- 처리 ----------
def resolve(kind: Kind, target_id: int, remove: bool, reason: str | None, admin_name: str) -> None:
    """신고를 처리한다. remove면 학생에게 보이지 않게 숨긴다. reason을 안 주면 가장 많은 신고 이유를 적는다."""
    now = _now()
    with store.engine.begin() as conn:
        # 두 관리자가 같은 신고를 함께 처리하지 않게, 그 글을 잠근 뒤에 아직 처리 전인지 본다
        row = _target(conn, kind, target_id, lock=True)
        waiting = conn.execute(_pending().where((REPORT.c.kind == kind) & (REPORT.c.target_id == target_id))).first()
        if row is None or waiting is None:
            raise NotPending
        reports = _reports(conn, {(kind, target_id)})[kind, target_id]
        if remove:
            table = POST if kind == "post" else COMMENT
            conn.execute(update(table).where(table.c.id == target_id).values(deleted_at=now))
        _log(conn, kind, row, "removed" if remove else "kept", reason or _top_reason(reports), admin_name, now)


def restore(kind: Kind, target_id: int, admin_name: str) -> None:
    """지운 글이나 댓글을 다시 보이게 하고 처리를 끝낸다."""
    now = _now()
    with store.engine.begin() as conn:
        row, last = _target(conn, kind, target_id, lock=True), _last_review(conn, kind, target_id)
        if row is None or last is None or last.result != "removed":
            raise NotRestorable
        _show_again(conn, kind, row, now)
        _log(conn, kind, row, "restored", last.reason, admin_name, now)


def undo(kind: Kind, target_id: int) -> None:
    """방금 한 삭제나 이상 없음을 없던 것으로 한다. 신고는 다시 처리 전이 된다."""
    now = _now()
    with store.engine.begin() as conn:
        row, last = _target(conn, kind, target_id, lock=True), _last_review(conn, kind, target_id)
        if row is None or last is None or last.result == "restored" or last.created_at < now - UNDO_KEEP:
            raise NotRestorable
        if last.result == "removed":
            _show_again(conn, kind, row, now)
        conn.execute(delete(REVIEW).where(REVIEW.c.id == last.id))


def _last_review(conn: Connection, kind: str, target_id: int) -> Any:
    mine = (REVIEW.c.kind == kind) & (REVIEW.c.target_id == target_id)
    return conn.execute(select(REVIEW).where(mine).order_by(REVIEW.c.id.desc()).limit(1)).first()


def _show_again(conn: Connection, kind: str, row: dict[str, Any], now: datetime) -> None:
    hidden = row["deleted_at"]
    # 30일이 지났거나 글쓴이가 탈퇴했으면 내용이 이미 지워졌다
    if hidden is None or hidden < now - REPORTED_KEEP or row["student_id"] == GONE:
        raise NotRestorable
    table = POST if kind == "post" else COMMENT
    conn.execute(update(table).where(table.c.id == row["id"]).values(deleted_at=None))


def _log(
    conn: Connection, kind: str, row: dict[str, Any], result: str, reason: str, admin_name: str, now: datetime
) -> None:
    conn.execute(
        insert(REVIEW).values(
            kind=kind,
            target_id=row["id"],
            author_id=row["student_id"],
            anonymous=_nameless(row),
            result=result,
            reason=reason,
            title=row["title"] if kind == "post" else row["body"],
            admin_name=admin_name,
            created_at=now,
        )
    )


# ---------- 처리 완료 ----------
def done() -> list[dict[str, Any]]:
    """처리한 글과 댓글. 글마다 마지막 처리만, 최근 것부터. 새 신고가 들어와 처리 전으로 돌아간 것은 빠진다."""
    with store.engine.connect() as conn:
        waiting = {(kind, target_id) for kind, target_id in conn.execute(_pending())}
        rows = [dict(r) for r in conn.execute(select(REVIEW).order_by(REVIEW.c.id.desc())).mappings()]
        hidden: set[Target] = {("post", i) for i in _hidden(conn, POST)} | {
            ("comment", i) for i in _hidden(conn, COMMENT)
        }
    seen: set[Target] = set()
    out = []
    for row in rows:
        key = (row["kind"], row["target_id"])
        if key in seen:
            continue
        seen.add(key)
        if key not in waiting:
            out.append({**row, "restorable": row["result"] == "removed" and key in hidden})
    return out


def _hidden(conn: Connection, table: Any) -> list[int]:
    """숨긴 지 30일이 지나지 않아 아직 되돌릴 수 있는 것. 탈퇴한 학생이 남긴 빈 자리는 뺀다."""
    query = select(table.c.id).where((table.c.deleted_at >= _now() - REPORTED_KEEP) & (table.c.student_id != GONE))
    return list(conn.execute(query).scalars())
