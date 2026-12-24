"""커뮤니티 화면 (시안 6a 목록, 6b 글 상세, 6c 글쓰기, 6d 사진, 6e 내 글, 6f 닉네임).

쓴 사람은 닉네임과 입학 연도(24학번)로 보인다. 익명으로 쓴 글은 닉네임 없이 입학 연도만 보인다.
학번과 이름은 어떤 응답에도 넣지 않는다.
"""

import logging
import re
import secrets
from typing import Annotated, Any, Literal

from fastapi import APIRouter, HTTPException, Query, Request, Response
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, Field, StringConstraints

from app import community as data
from app.api.deps import CatalogDep, StudentDep
from app.catalog import Catalog
from app.clean_photos import remove as remove_photos
from app.images import BadImage, to_avatar, to_webp
from app.models import Student
from app.photos import PhotosUnavailable, photos
from app.store import KST

router = APIRouter(prefix="/api/community")
log = logging.getLogger(__name__)
PAGE = 20
UPLOAD_MAX = 10 * 1024 * 1024
UNUSED_MAX = 20  # 글에 붙이지 않고 올려 둘 수 있는 사진의 수
TOO_BIG = "사진은 한 장에 10MB까지 올릴 수 있어요."


def my_tracks(student: Student, catalog: Catalog) -> list[str]:
    """글을 쓸 수 있는 트랙: 내 1트랙과 2트랙."""
    program = student.program
    return settled_tracks(
        (program.track1, program.track2), program.status, student.year, student.admission_unit_id, catalog
    )


def settled_tracks(
    tracks: tuple[str | None, str | None], status: str, year: int, admission_unit_id: str, catalog: Catalog
) -> list[str]:
    """그 학생의 트랙이라고 할 수 있는 것. 아직 트랙을 정하지 않은 1학년은 없다.

    온보딩에서 골라 보기만 한 트랙은 내 트랙이 아니다. 다만 학과·전공으로 들어온 학생의 제1전공은 정해져 있다.
    """
    units = [u for u in tracks if u in catalog.units]
    if status == "confirmed" or year > 1:
        return units
    home = catalog.admission_units[admission_unit_id]
    return [u for u in units if home["kind"] in ("department", "major") and u in home["unit_ids"]]


def _unit(unit_id: str, catalog: Catalog) -> dict[str, str]:
    return {"id": unit_id, "name": catalog.units[unit_id]["name"] if unit_id in catalog.units else "기타"}


def _who(cohort: int) -> str:
    return f"{cohort % 100:02d}학번"


def _card(row: dict[str, Any], catalog: Catalog) -> dict[str, Any]:
    return {
        "id": row["id"],
        "track": _unit(row["track_id"], catalog),
        "title": row["title"],
        "excerpt": " ".join(row["body"].split())[:100],
        "author": _who(row["cohort"]),
        # 익명이거나 아직 닉네임이 없으면 비어 있고, 화면에는 "익명"이 나온다
        "nickname": None if row["anonymous"] else row["nickname"],
        "created_at": row["created_at"].isoformat(),
        "comments": row["comments"],
        "likes": row["likes"],
        "photo_url": _photo_url(row["photo_id"]) if row["photo_id"] else None,
        "photo_count": row["photo_count"],
    }


def _post(post_id: int, student: Student) -> dict[str, Any]:
    row = data.post(student.id, post_id)
    if row is None:
        raise HTTPException(status_code=404, detail="삭제된 글이에요.")
    return row


def _my_post(post_id: int, student: Student) -> dict[str, Any]:
    row = _post(post_id, student)
    if row["student_id"] != student.id:
        raise HTTPException(status_code=403, detail="내가 쓴 글만 고치거나 지울 수 있어요.")
    return row


def _comment(comment_id: int, student: Student) -> dict[str, Any]:
    row = data.comment(student.id, comment_id)
    if row is None:
        raise HTTPException(status_code=404, detail="삭제된 댓글이에요.")
    return row


def _my_comment(comment_id: int, student: Student) -> dict[str, Any]:
    row = _comment(comment_id, student)
    if row["student_id"] != student.id:
        raise HTTPException(status_code=403, detail="내가 쓴 댓글만 고치거나 지울 수 있어요.")
    return row


# ---------- 목록 ----------
@router.get("/posts")
def feed(
    student: StudentDep,
    catalog: CatalogDep,
    track: Annotated[str | None, Query(max_length=40)] = None,
    before: int | None = None,
) -> dict[str, Any]:
    """6a 글 목록. track을 안 주면 내 트랙의 글을 섞어서 준다. 내 트랙이 없으면 모든 트랙의 글이다."""
    if track is not None and track not in catalog.units:
        raise HTTPException(status_code=422, detail="없는 트랙이에요.")
    mine = my_tracks(student, catalog)
    scope = [track] if track else (mine or None)
    rows = data.posts(student.id, scope, before, PAGE + 1)
    return {
        "popular": [_card(r, catalog) for r in data.popular(student.id, scope)] if before is None else [],
        "items": [_card(r, catalog) for r in rows[:PAGE]],
        "next": rows[PAGE - 1]["id"] if len(rows) > PAGE else None,
    }


@router.get("/tracks")
def tracks(student: StudentDep, catalog: CatalogDep) -> dict[str, Any]:
    """목록의 탭: 내 트랙과, 골라서 볼 수 있는 다른 트랙."""
    mine = my_tracks(student, catalog)
    return {
        "mine": [_unit(u, catalog) for u in mine],
        "others": [
            {**_unit(u, catalog), "college": catalog.units[u]["college"]}
            for u in catalog.selectable_units()
            if u not in mine
        ],
    }


@router.get("/mine")
def my_posts(
    student: StudentDep,
    catalog: CatalogDep,
    tab: Literal["written", "commented", "liked", "bookmarked"] = "written",
) -> dict[str, Any]:
    """6e 내 글."""
    rows = data.my_posts(student.id, tab)
    return {"items": [{**_card(r, catalog), "new": r["new"], "mine": r["student_id"] == student.id} for r in rows]}


# ---------- 닉네임 ----------
NICKNAME_MIN, NICKNAME_MAX = 2, 10
# 운영자로 오해할 만한 말, 화면의 표시와 헷갈리는 말. 들어 있기만 해도 쓸 수 없다
RESERVED = ("운영", "관리자", "공식", "공지", "코스핏", "coursefit", "admin", "익명", "글쓴이", "탈퇴")
NicknameProblem = Literal["short", "long", "chars", "reserved", "taken"]
NICKNAME_MESSAGE: dict[str, str] = {
    "short": "2자 이상 써 주세요",
    "long": "10자까지 쓸 수 있어요",
    "chars": "한글, 영문, 숫자만 쓸 수 있어요",
    "reserved": "이 닉네임은 쓸 수 없어요",
    "taken": "이미 사용 중인 닉네임이에요.",
}


def nickname_problem(nickname: str) -> NicknameProblem | None:
    """닉네임의 꼴이 맞는지. 다른 학생이 쓰는지는 따로 본다."""
    if len(nickname) < NICKNAME_MIN:
        return "short"
    if len(nickname) > NICKNAME_MAX:
        return "long"
    # 띄어쓰기는 "근엄한 날치"처럼 낱말 사이에 한 칸만 쓸 수 있다
    if not re.fullmatch(r"[가-힣A-Za-z0-9]+( [가-힣A-Za-z0-9]+)?", nickname):
        return "chars"
    if any(word in nickname.lower() for word in RESERVED):
        return "reserved"
    return None


def _profile(student: Student) -> dict[str, Any]:
    # 이 기능 전에 로그인한 학생은 닉네임이 없으므로 여기서 지어 준다
    row = data.ensure_nickname(student.id)
    changed = row["changed_at"]
    return {
        "nickname": row["nickname"],
        "avatar_url": _avatar_url(row["avatar"]),
        "author": _who(student.cohort),
        # 이때부터 닉네임을 바꿀 수 있다. 자동으로 받은 이름을 아직 바꾸지 않았으면 비어 있다 (바로 바꿀 수 있다)
        "changeable_at": (changed + data.NICKNAME_EVERY).isoformat() if changed else None,
    }


@router.get("/me")
def me(student: StudentDep) -> dict[str, Any]:
    """내 닉네임 (6e 맨 위, MY의 커뮤니티 칸)."""
    return _profile(student)


@router.get("/nickname")
def check_nickname(student: StudentDep, name: Annotated[str, Query(max_length=40)]) -> dict[str, Any]:
    """입력하는 동안 쓸 수 있는 닉네임인지 알려준다. problem이 비어 있으면 쓸 수 있다."""
    problem = nickname_problem(name.strip())
    if problem is None and data.nickname_taken(name.strip(), student.id):
        problem = "taken"
    return {"problem": problem}


class NicknameIn(BaseModel):
    nickname: Annotated[str, StringConstraints(strip_whitespace=True, max_length=40)]


@router.put("/nickname")
def set_nickname(body: NicknameIn, student: StudentDep) -> dict[str, Any]:
    """6c-2 닉네임 정하기, 6f 닉네임 바꾸기. 처음 정한 뒤로는 30일에 한 번 바꿀 수 있다."""
    problem = nickname_problem(body.nickname)
    if problem is not None:
        raise HTTPException(status_code=422, detail=NICKNAME_MESSAGE[problem])
    taken = HTTPException(status_code=409, detail=NICKNAME_MESSAGE["taken"])
    if data.nickname_taken(body.nickname, student.id):
        raise taken
    try:
        data.set_nickname(student.id, body.nickname)
    except data.NicknameTaken as error:
        raise taken from error  # 거의 같은 때에 다른 학생이 먼저 정했다
    except data.NicknameTooSoon as error:
        day = error.at.astimezone(KST)
        detail = f"닉네임은 30일에 한 번 바꿀 수 있어요. {day.year}년 {day.month}월 {day.day}일부터 바꿀 수 있어요."
        raise HTTPException(status_code=409, detail=detail) from error
    return _profile(student)


def _need_nickname(student: Student) -> None:
    """글과 댓글에 보일 닉네임. 이 기능 전에 로그인해 아직 없는 학생에게는 지어 준다."""
    data.ensure_nickname(student.id)


# ---------- 글 ----------
Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]


class PostIn(BaseModel):
    track_id: str
    title: Annotated[Text, Field(max_length=60)]
    body: Annotated[Text, Field(max_length=5000)]
    photo_ids: list[str] = Field(default_factory=list, max_length=data.PHOTOS_MAX)
    anonymous: bool = False


BAD_PHOTO = HTTPException(status_code=422, detail="사진을 다시 올려 주세요.")


@router.post("/posts")
def write(body: PostIn, student: StudentDep, catalog: CatalogDep) -> dict[str, Any]:
    """6c 글쓰기. 내 1트랙과 2트랙에만 쓸 수 있다."""
    if body.track_id not in my_tracks(student, catalog):
        raise HTTPException(status_code=403, detail="내 트랙에만 글을 쓸 수 있어요.")
    _need_nickname(student)
    try:
        post_id = data.add_post(student.id, body.track_id, body.title, body.body, body.photo_ids, body.anonymous)
        return {"id": post_id}
    except data.PhotoError as error:
        raise BAD_PHOTO from error


@router.get("/posts/{post_id}")
def detail(post_id: int, student: StudentDep, catalog: CatalogDep) -> dict[str, Any]:
    """6b 글 상세와 댓글. 글쓴이가 열면 새 댓글 표시가 사라진다."""
    row = _post(post_id, student)
    mine = row["student_id"] == student.id
    if mine:
        data.mark_seen(post_id)
    return {
        **_card(row, catalog),
        "body": row["body"],
        "anonymous": row["anonymous"],
        # 맨 위 글쓴이 줄의 프로필 사진. 익명 글이면 비어 있고 상상부기가 보인다
        "avatar_url": None if row["anonymous"] else _avatar_url(row["avatar"]),
        "mine": mine,
        "liked": data.liked_post(student.id, post_id),
        "bookmarked": data.bookmarked_post(student.id, post_id),
        "popular": post_id in {p["id"] for p in data.popular(student.id, [row["track_id"]])},
        "photos": [
            {"id": p["id"], "url": _photo_url(p["id"]), "width": p["width"], "height": p["height"]}
            for p in data.post_photos(post_id)
        ],
        "thread": _thread(row, student),
    }


def _thread(post: dict[str, Any], student: Student) -> list[dict[str, Any]]:
    """댓글을 답글과 묶는다. 지운 댓글은 자리만 남긴다. 남은 답글이 없으면 자리도 남기지 않는다.

    익명으로 단 댓글과 익명 글에 글쓴이가 단 댓글은 닉네임과 프로필 사진을 숨긴다.
    닉네임이 보이는 글에 글쓴이가 익명으로 단 댓글은 "글쓴이" 표시도 숨긴다 (누구인지 드러나므로).
    """
    out: list[dict[str, Any]] = []
    by_id: dict[int, dict[str, Any]] = {}
    for c in data.comments(post["id"], student.id):
        gone = c["deleted_at"] is not None
        writer = not gone and c["student_id"] == post["student_id"]
        hidden = gone or c["anonymous"] or (writer and post["anonymous"])
        item = {
            "id": c["id"],
            "deleted": gone,
            "author": None if gone else _who(c["cohort"]),
            "nickname": None if hidden else c["nickname"],
            # 프로필 사진도 닉네임과 같이 숨긴다. 비어 있으면 상상부기다
            "avatar_url": None if hidden else _avatar_url(c["avatar"]),
            "by_writer": writer and (post["anonymous"] or not c["anonymous"]),
            "mine": not gone and c["student_id"] == student.id,
            "body": "" if gone else c["body"],  # 관리자가 숨긴 댓글은 되돌릴 수 있게 DB에 내용이 남아 있다
            "created_at": c["created_at"].isoformat(),
            "likes": c["likes"],
            "liked": c["liked"],
        }
        if c["parent_id"] is None:
            by_id[c["id"]] = {**item, "replies": []}
            out.append(by_id[c["id"]])
        elif not gone:
            by_id[c["parent_id"]]["replies"].append(item)
    return [c for c in out if c["replies"] or not c["deleted"]]


@router.put("/posts/{post_id}")
def edit(post_id: int, body: PostIn, student: StudentDep, catalog: CatalogDep) -> dict[str, Any]:
    row = _my_post(post_id, student)
    # 트랙을 바꾼 뒤에도 전에 쓴 글은 그 트랙에 둔 채로 고칠 수 있다
    if body.track_id not in {*my_tracks(student, catalog), row["track_id"]}:
        raise HTTPException(status_code=403, detail="내 트랙에만 글을 쓸 수 있어요.")
    _need_nickname(student)
    try:
        removed = data.edit_post(row, body.track_id, body.title, body.body, body.photo_ids, body.anonymous)
    except data.PhotoError as error:
        raise BAD_PHOTO from error
    remove_photos(removed)
    return {"id": post_id}


@router.post("/posts/{post_id}/remove")
def remove(post_id: int, student: StudentDep) -> dict[str, Any]:
    _my_post(post_id, student)
    remove_photos(data.delete_post(post_id))
    return {"ok": True}


class SwitchIn(BaseModel):
    on: bool


# 내 글과 댓글에는 좋아요를 누를 수 없다. 전에 눌러 둔 것을 끄는 것은 된다
OWN_POST_LIKE = HTTPException(status_code=403, detail="내 글에는 좋아요를 누를 수 없어요.")
OWN_COMMENT_LIKE = HTTPException(status_code=403, detail="내 댓글에는 좋아요를 누를 수 없어요.")


@router.put("/posts/{post_id}/like")
def like(post_id: int, body: SwitchIn, student: StudentDep) -> dict[str, Any]:
    if _post(post_id, student)["student_id"] == student.id and body.on:
        raise OWN_POST_LIKE
    return data.set_post_like(student.id, post_id, body.on)


@router.put("/posts/{post_id}/bookmark")
def bookmark(post_id: int, body: SwitchIn, student: StudentDep) -> dict[str, Any]:
    """글을 북마크하거나 뺀다. 좋아요와 달리 내 글도 북마크할 수 있다."""
    _post(post_id, student)
    data.set_bookmark(student.id, post_id, body.on)
    return {"bookmarked": body.on}


# ---------- 댓글 ----------
class CommentIn(BaseModel):
    body: Annotated[Text, Field(max_length=1000)]


class NewCommentIn(CommentIn):
    parent_id: int | None = None
    anonymous: bool = False


@router.post("/posts/{post_id}/comments")
def write_comment(post_id: int, body: NewCommentIn, student: StudentDep) -> dict[str, Any]:
    """댓글이나 답글을 단다. 답글은 한 단계까지만 단다. 내가 익명으로 쓴 글에는 늘 익명으로 단다."""
    post = _post(post_id, student)
    anonymous = body.anonymous or (post["anonymous"] and post["student_id"] == student.id)
    _need_nickname(student)
    if body.parent_id is not None:
        parent = _comment(body.parent_id, student)
        if parent["post_id"] != post_id or parent["parent_id"] is not None:
            raise HTTPException(status_code=422, detail="답글을 달 수 없는 댓글이에요.")
    return {"id": data.add_comment(student.id, post_id, body.parent_id, body.body, anonymous)}


@router.put("/comments/{comment_id}")
def edit_comment(comment_id: int, body: CommentIn, student: StudentDep) -> dict[str, Any]:
    _my_comment(comment_id, student)
    data.edit_comment(comment_id, body.body)
    return {"id": comment_id}


@router.post("/comments/{comment_id}/remove")
def remove_comment(comment_id: int, student: StudentDep) -> dict[str, Any]:
    data.delete_comment(_my_comment(comment_id, student))
    return {"ok": True}


@router.put("/comments/{comment_id}/like")
def like_comment(comment_id: int, body: SwitchIn, student: StudentDep) -> dict[str, Any]:
    if _comment(comment_id, student)["student_id"] == student.id and body.on:
        raise OWN_COMMENT_LIKE
    return data.set_comment_like(student.id, comment_id, body.on)


# ---------- 신고 ----------
Reason = Literal["욕설 · 비하", "광고 · 홍보", "개인정보 노출", "음란하거나 불쾌한 내용", "기타"]


class ReportIn(BaseModel):
    kind: Literal["post", "comment"]
    id: int
    reason: Reason
    detail: Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)] = ""


@router.post("/reports")
def report(body: ReportIn, student: StudentDep) -> dict[str, Any]:
    """6b-1 글이나 댓글을 신고한다."""
    row = _post(body.id, student) if body.kind == "post" else _comment(body.id, student)
    if row["student_id"] == student.id:
        raise HTTPException(status_code=409, detail="내가 쓴 것은 신고할 수 없어요.")
    if body.reason == "기타" and not body.detail:
        raise HTTPException(status_code=422, detail="신고하는 까닭을 적어 주세요.")
    snapshot = f"{row['title']}\n\n{row['body']}" if body.kind == "post" else row["body"]
    data.report(student.id, body.kind, body.id, row["student_id"], body.reason, body.detail or None, snapshot)
    return {"ok": True}


# ---------- 사진 ----------
def _photo_url(photo_id: str) -> str:
    return f"/api/community/photos/{photo_id}.webp"


async def _read_body(request: Request) -> bytes:
    """보낸 파일을 읽는다. 10MB를 넘으면 끝까지 받지 않고 그만둔다."""
    raw = bytearray()
    async for chunk in request.stream():
        raw += chunk
        if len(raw) > UPLOAD_MAX:
            raise HTTPException(status_code=413, detail=TOO_BIG)
    return bytes(raw)


@router.post("/photos")
async def upload(request: Request, student: StudentDep) -> dict[str, Any]:
    """사진 한 장을 올린다. 본문에 파일을 그대로 담아 보낸다. 돌려준 id를 글을 등록할 때 photo_ids에 넣는다."""
    if await run_in_threadpool(data.unused_photos, student.id) >= UNUSED_MAX:
        raise HTTPException(status_code=429, detail="올려 둔 사진이 너무 많아요. 잠시 뒤에 다시 시도해 주세요.")
    raw = await _read_body(request)
    return await run_in_threadpool(_save_photo, raw, student.id)


def _save_photo(raw: bytes, student_id: str) -> dict[str, Any]:
    try:
        photo = to_webp(raw)
    except BadImage as error:
        raise HTTPException(status_code=422, detail=str(error)) from error
    photo_id = secrets.token_hex(16)
    # 기록을 먼저 남긴다. 파일 저장이 실패해도 정리 작업이 이 기록을 보고 치운다
    data.add_photo(photo_id, student_id, photo.width, photo.height)
    photos.put(photo_id, photo.data)
    return {"id": photo_id, "url": _photo_url(photo_id), "width": photo.width, "height": photo.height}


@router.get("/photos/{name}")
def photo(name: str) -> Response:
    """사진 파일. <img>는 로그인 헤더를 보낼 수 없어서, 추측할 수 없는 이름을 아는 사람에게 준다."""
    found = re.fullmatch(r"([0-9a-f]{32})\.webp", name)
    file = photos.get(found[1]) if found and data.photo_visible(found[1]) else None
    if file is None:
        raise HTTPException(status_code=404, detail="없는 사진이에요.")
    # 같은 이름의 내용은 바뀌지 않으니 브라우저가 하루 동안 다시 받지 않게 한다
    headers = {"Cache-Control": "private, max-age=86400", "X-Content-Type-Options": "nosniff"}
    return Response(file, media_type="image/webp", headers=headers)


# ---------- 프로필 사진 ----------
def _avatar_url(avatar: str | None) -> str | None:
    return f"/api/community/avatars/{avatar}.webp" if avatar else None


def _drop_avatar(avatar: str | None) -> None:
    """바꾸기 전의 프로필 사진 파일을 지운다. 지우지 못해도 다시 보여주지는 않는다 (avatar_visible)."""
    if avatar is None:
        return
    try:
        photos.delete(avatar)
    except PhotosUnavailable:
        log.warning("전에 쓰던 프로필 사진 파일을 지우지 못함")


@router.post("/avatar")
async def upload_avatar(request: Request, student: StudentDep) -> dict[str, Any]:
    """프로필 사진을 바꾼다. 본문에 파일을 그대로 담아 보낸다. 가운데를 정사각형으로 잘라 둔다."""
    raw = await _read_body(request)
    return await run_in_threadpool(_save_avatar, raw, student)


def _save_avatar(raw: bytes, student: Student) -> dict[str, Any]:
    try:
        photo = to_avatar(raw)
    except BadImage as error:
        raise HTTPException(status_code=422, detail=str(error)) from error
    avatar = secrets.token_hex(16)
    photos.put(avatar, photo.data)
    _drop_avatar(data.set_avatar(student.id, avatar))
    return _profile(student)


@router.post("/avatar/remove")
def remove_avatar(student: StudentDep) -> dict[str, Any]:
    """프로필 사진을 지우고 상상부기로 되돌린다."""
    _drop_avatar(data.set_avatar(student.id, None))
    return _profile(student)


@router.get("/avatars/{name}")
def avatar(name: str) -> Response:
    """프로필 사진 파일. 글 사진처럼 추측할 수 없는 이름을 아는 사람에게 준다."""
    found = re.fullmatch(r"([0-9a-f]{32})\.webp", name)
    file = photos.get(found[1]) if found and data.avatar_visible(found[1]) else None
    if file is None:
        raise HTTPException(status_code=404, detail="없는 사진이에요.")
    headers = {"Cache-Control": "private, max-age=86400", "X-Content-Type-Options": "nosniff"}
    return Response(file, media_type="image/webp", headers=headers)


@router.post("/photos/{photo_id}/remove")
def remove_photo(photo_id: str, student: StudentDep) -> dict[str, Any]:
    """글에 붙이기 전의 사진을 뺀다."""
    if data.my_unused_photo(student.id, photo_id):
        remove_photos([photo_id])
    return {"ok": True}
