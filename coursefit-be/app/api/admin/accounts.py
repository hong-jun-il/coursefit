"""관리자 계정 (시안 A11, A11-1, A11-1-1~3). 전체 관리자만 쓴다."""

from typing import Annotated, Any

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, StringConstraints

from app import admin
from app.admin import Admin, Role
from app.api.admin.deps import allow, colleges
from app.api.deps import CatalogDep
from app.catalog import Catalog

router = APIRouter(prefix="/accounts")
MasterDep = Annotated[Admin, allow("accounts")]

NOT_FOUND = HTTPException(status_code=404, detail="없는 계정이에요.")
MINE = HTTPException(status_code=409, detail="내 계정은 바꾸거나 삭제할 수 없어요.")
Email = Annotated[str, StringConstraints(strip_whitespace=True, max_length=200, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")]


class RoleIn(BaseModel):
    role: Role
    college: str | None = None  # 단과대 관리자일 때 맡을 단과대


class InviteIn(RoleIn):
    email: Email


def _scope(body: RoleIn, catalog: Catalog) -> str | None:
    """맡을 단과대. 단과대 관리자에게만 있다."""
    if body.role != "college":
        return None
    if body.college not in colleges(catalog):
        raise HTTPException(status_code=422, detail="담당 단과대를 골라 주세요.")
    return body.college


def _other(admin_id: int, me: Admin) -> Admin:
    """내 것이 아닌 계정. 내 계정을 바꾸지 못하게 해서, 전체 관리자가 하나도 없는 일을 막는다."""
    if admin_id == me.id:
        raise MINE
    found = admin.account(admin_id)
    if found is None:
        raise NOT_FOUND
    return found


@router.get("")
def accounts(me: MasterDep, catalog: CatalogDep) -> dict[str, Any]:
    return {
        "items": [
            {
                "id": row["id"],
                "name": admin.name_of(row["role"], row["college"]),
                "email": row["email"],
                "role": row["role"],
                "college": row["college"],
                "mine": row["id"] == me.id,
                # 비밀번호를 아직 정하지 않았으면 초대한 때를, 정했으면 마지막으로 접속한 때를 보여준다
                "joined": row["password_hash"] is not None,
                "invited_at": row["invited_at"].isoformat(),
                "seen_at": row["seen_at"].isoformat() if row["seen_at"] else None,
            }
            for row in admin.accounts()
        ],
        "colleges": colleges(catalog),
        "roles": [{"role": role, "menus": menus} for role, menus in admin.MENUS.items()],
    }


@router.post("")
def invite(body: InviteIn, _: MasterDep, catalog: CatalogDep) -> dict[str, Any]:
    """계정을 만들고 비밀번호를 정할 링크를 준다. 링크에 든 값은 이때만 알 수 있다."""
    try:
        admin_id, token = admin.invite(body.email, body.role, _scope(body, catalog))
    except admin.EmailTaken as error:
        raise HTTPException(status_code=409, detail="이미 관리자로 등록된 이메일이에요.") from error
    return {"id": admin_id, "token": token}


@router.put("/{admin_id}")
def change(admin_id: int, body: RoleIn, me: MasterDep, catalog: CatalogDep) -> dict[str, bool]:
    _other(admin_id, me)
    admin.change(admin_id, body.role, _scope(body, catalog))
    return {"ok": True}


@router.post("/{admin_id}/link")
def renew_link(admin_id: int, _: MasterDep) -> dict[str, str]:
    """링크를 새로 만든다. 초대를 다시 하거나, 비밀번호를 잊은 관리자에게 줄 때 쓴다."""
    if admin.account(admin_id) is None:
        raise NOT_FOUND
    return {"token": admin.renew_link(admin_id)}


@router.post("/{admin_id}/remove")
def remove(admin_id: int, me: MasterDep) -> dict[str, bool]:
    _other(admin_id, me)
    admin.remove(admin_id)
    return {"ok": True}
