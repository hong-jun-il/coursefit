from typing import Annotated, Any

from fastapi import Cookie, Depends, HTTPException, Request, Response

from app import admin
from app.admin import Admin, Menu
from app.catalog import Catalog
from app.standards import current_catalog

COOKIE = "hangil_admin"


def current_admin(hangil_admin: Annotated[str | None, Cookie()] = None) -> Admin:
    found = admin.current(hangil_admin) if hangil_admin else None
    if found is None:
        raise HTTPException(status_code=401, detail="로그인이 필요해요.")
    return found


AdminDep = Annotated[Admin, Depends(current_admin)]
# 같은 브라우저에 학생으로도 로그인해 있을 수 있어, 학생의 학번에 맞춘 것(app.api.deps)을 쓰지 않는다
CatalogDep = Annotated[Catalog, Depends(current_catalog)]


def allow(menu: Menu) -> Any:
    """그 메뉴를 쓸 수 있는 관리자만 들어오게 한다. 라우트의 인자에 Annotated로 단다."""

    def check(me: AdminDep) -> Admin:
        if menu not in me.menus:
            raise HTTPException(status_code=403, detail="이 화면은 볼 수 없어요.")
        return me

    return Depends(check)


def open_browser(request: Request, response: Response, token: str) -> None:
    """로그인한 브라우저에 쿠키를 준다. 자바스크립트로 읽을 수 없고, 다른 사이트에서 보낸 요청에는 실리지 않는다.

    기한을 적지 않아 브라우저를 닫으면 사라진다. 열어 둔 동안 언제 풀리는지는 DB의 세션이 정한다.
    """
    # 앞에 서버가 여러 대면 "https, http"처럼 온다. 맨 앞이 브라우저가 쓴 것이다
    secure = request.headers.get("x-forwarded-proto", request.url.scheme).split(",")[0].strip() == "https"
    response.set_cookie(
        COOKIE,
        token,
        path="/api/admin",
        httponly=True,
        samesite="strict",
        secure=secure,
    )


def colleges(catalog: Catalog) -> list[str]:
    """학교의 단과대. 편성표에 나오는 순서다."""
    return list(dict.fromkeys(u["college"] for u in catalog.units.values()))


def own_unit(me: Admin, unit_id: str, catalog: Catalog) -> dict[str, Any]:
    """이 관리자가 볼 수 있는 트랙·학과. 단과대 관리자가 다른 단과대의 것을 열면 막는다."""
    unit = catalog.units.get(unit_id)
    if unit is None or not unit["selectable"]:
        raise HTTPException(status_code=404, detail="없는 트랙이에요.")
    if me.college and unit["college"] != me.college:
        raise HTTPException(status_code=403, detail="담당 단과대의 트랙이 아니에요.")
    return unit
