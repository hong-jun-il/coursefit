"""관리자 로그인과 비밀번호 정하기 (시안 A0, A0-1, A0-4)."""

from typing import Annotated, Any

from fastapi import APIRouter, Cookie, HTTPException, Request, Response
from pydantic import BaseModel, Field

from app import admin, moderation
from app.admin import Admin
from app.api.admin.deps import COOKIE, AdminDep, open_browser

router = APIRouter()

LOGIN_FAILED = "아이디 또는 비밀번호가 맞지 않아요. 다시 입력해 주세요."
LOGIN_LOCKED = "로그인에 여러 번 실패했어요. 10분 뒤에 다시 시도해 주세요."
BUSY = HTTPException(status_code=503, detail="로그인 요청이 많아요. 잠시 뒤에 다시 시도해 주세요.")
LINK_INVALID = HTTPException(status_code=404, detail="이 링크는 쓸 수 없어요. 새 링크를 받아 주세요.")


def brief(me: Admin) -> dict[str, Any]:
    return {"name": me.name, "email": me.email, "role": me.role, "college": me.college, "menus": me.menus}


class LoginIn(BaseModel):
    email: str = Field(max_length=200)
    password: str = Field(max_length=200)


@router.post("/login")
def login(body: LoginIn, request: Request, response: Response) -> dict[str, bool]:
    """이메일과 비밀번호 가운데 어느 쪽이 틀렸는지는 알려 주지 않는다."""
    try:
        token = admin.login(body.email, body.password)
    except admin.LoginLocked as error:
        raise HTTPException(status_code=429, detail=LOGIN_LOCKED) from error
    except admin.LoginFailed as error:
        raise HTTPException(status_code=401, detail=LOGIN_FAILED) from error
    except admin.Busy as error:
        raise BUSY from error
    open_browser(request, response, token)
    return {"ok": True}


@router.post("/logout")
def logout(response: Response, hangil_admin: Annotated[str | None, Cookie()] = None) -> dict[str, bool]:
    if hangil_admin:
        admin.logout(hangil_admin)
    response.delete_cookie(COOKIE, path="/api/admin")
    return {"ok": True}


@router.get("/me")
def me(me: AdminDep) -> dict[str, Any]:
    """왼쪽 메뉴가 쓰는 것: 누구인지, 열 수 있는 메뉴, 처리할 신고의 수."""
    return {**brief(me), "reports": moderation.pending_count() if "reports" in me.menus else 0}


class LinkIn(BaseModel):
    token: str = Field(max_length=100)


class PasswordIn(LinkIn):
    password: str = Field(min_length=admin.PASSWORD_MIN, max_length=admin.PASSWORD_MAX)


# 링크에 든 값은 주소에 적지 않고 본문으로 받는다. 주소는 서버의 접속 기록에 남는다
@router.post("/link")
def link(body: LinkIn) -> dict[str, Any]:
    """초대 링크를 열었을 때: 어떤 계정의 비밀번호를 정하는지."""
    found = admin.by_link(body.token)
    if found is None:
        raise LINK_INVALID
    return brief(found)


@router.post("/link/password")
def set_password(body: PasswordIn, request: Request, response: Response) -> dict[str, bool]:
    """비밀번호를 정하고 바로 로그인한다."""
    try:
        token = admin.set_password(body.token, body.password)
    except admin.LinkInvalid as error:
        raise LINK_INVALID from error
    except admin.Busy as error:
        raise BUSY from error
    open_browser(request, response, token)
    return {"ok": True}
