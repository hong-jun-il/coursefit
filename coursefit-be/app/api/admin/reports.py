"""신고 처리 (시안 A4, A4-1~3, A5, A6). 전체 관리자와 커뮤니티 운영이 쓴다."""

import re
from typing import Annotated, Any, Literal

from fastapi import APIRouter, HTTPException, Query, Response
from pydantic import BaseModel

from app import moderation
from app.admin import Admin
from app.api.admin.deps import allow
from app.api.community import Reason
from app.api.deps import CatalogDep
from app.moderation import Kind
from app.photos import photos

router = APIRouter(prefix="/reports")
ReporterDep = Annotated[Admin, allow("reports")]
DONE_SHOWN = 200  # 처리 완료 목록에 보일 최근 기록의 수


@router.get("")
def reports(
    _: ReporterDep, tab: Literal["pending", "done"] = "pending", q: Annotated[str, Query(max_length=100)] = ""
) -> dict[str, Any]:
    """처리 전이나 처리 완료 목록. 두 탭의 수를 함께 준다. 찾은 말은 글의 제목과 댓글의 내용에서 찾는다."""
    waiting, done = moderation.pending(), moderation.done()
    counts = {"pending": len(waiting), "done": len(done)}
    word = q.strip().lower()
    if tab == "pending":
        items = [{**r, "at": r["at"].isoformat()} for r in waiting if word in r["text"].lower()]
        return {"counts": counts, "items": items}
    found = [r for r in done if word in r["title"].lower()][:DONE_SHOWN]
    return {
        "counts": counts,
        "items": [
            {
                "kind": r["kind"],
                "id": r["target_id"],
                "text": r["title"],  # 탈퇴한 학생의 글이면 비어 있다
                "reason": r["reason"],
                "result": r["result"],
                "admin": r["admin_name"],
                "at": r["created_at"].isoformat(),
                "restorable": r["restorable"],
            }
            for r in found
        ],
    }


@router.get("/photos/{name}")
def photo(name: str, _: ReporterDep) -> Response:
    """신고된 글의 사진. 숨긴 글과 글쓴이가 뺀 사진도 관리자에게는 보여준다."""
    found = re.fullmatch(r"([0-9a-f]{32})\.webp", name)
    file = photos.get(found[1]) if found and moderation.photo_of_report(found[1]) else None
    if file is None:
        raise HTTPException(status_code=404, detail="없는 사진이에요.")
    return Response(file, media_type="image/webp", headers={"Cache-Control": "private, no-store"})


@router.get("/{kind}/{target_id}")
def detail(kind: Kind, target_id: int, _: ReporterDep, catalog: CatalogDep) -> dict[str, Any]:
    found = moderation.detail(kind, target_id)
    if found is None:
        raise HTTPException(status_code=404, detail="글쓴이가 지운 글이에요.")
    track = catalog.units.get(found.pop("track_id"))
    return {
        **found,
        "track": track["name"] if track else "기타",
        "created_at": found["created_at"].isoformat(),
        "photos": [
            {"url": f"/api/admin/reports/photos/{p['id']}.webp", "width": p["width"], "height": p["height"]}
            for p in found["photos"]
        ],
    }


class ResolveIn(BaseModel):
    remove: bool
    reason: Reason | None = None  # 지울 때 고른 이유


@router.post("/{kind}/{target_id}")
def resolve(kind: Kind, target_id: int, body: ResolveIn, me: ReporterDep) -> dict[str, bool]:
    try:
        moderation.resolve(kind, target_id, body.remove, body.reason if body.remove else None, me.name)
    except moderation.NotPending as error:
        raise HTTPException(status_code=409, detail="이미 처리했거나 글쓴이가 지운 글이에요.") from error
    return {"ok": True}


@router.post("/{kind}/{target_id}/undo")
def undo(kind: Kind, target_id: int, _: ReporterDep) -> dict[str, bool]:
    """방금 한 처리를 되돌린다 (알림의 "되돌리기"). 신고는 다시 처리 전으로 온다."""
    try:
        moderation.undo(kind, target_id)
    except moderation.NotRestorable as error:
        raise HTTPException(status_code=409, detail="지금은 되돌릴 수 없어요.") from error
    return {"ok": True}


@router.post("/{kind}/{target_id}/restore")
def restore(kind: Kind, target_id: int, me: ReporterDep) -> dict[str, bool]:
    try:
        moderation.restore(kind, target_id, me.name)
    except moderation.NotRestorable as error:
        detail = "복구할 수 없어요. 이미 복구했거나 30일이 지난 글이에요."
        raise HTTPException(status_code=409, detail=detail) from error
    return {"ok": True}
