"""관리자 화면의 API. 주소는 모두 /api/admin으로 시작한다.

로그인한 브라우저는 쿠키로 알아본다 (deps.py). 화면마다 어떤 역할이 쓸 수 있는지는 app/admin.py의 MENUS가 정하고,
라우트마다 allow("메뉴")로 한 번 더 막는다. 단과대 관리자는 맡은 단과대의 것만 보고 고친다.
"""

from fastapi import APIRouter, Depends, Response

from app.api.admin import accounts, auth, curriculum, demand, jobs, reports, standards, stats


def not_stored(response: Response) -> None:
    """브라우저나 중간의 서버가 관리자 화면의 응답을 저장해 두지 않게 한다."""
    response.headers["Cache-Control"] = "private, no-store"


router = APIRouter(prefix="/api/admin", dependencies=[Depends(not_stored)])
for part in (auth, accounts, reports, standards, curriculum, demand, stats, jobs):
    router.include_router(part.router)
