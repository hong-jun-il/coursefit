from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.exc import SQLAlchemyError

from app import monitoring, standards
from app.api import admin, chat, community, seniors, timetable, timetable_recommend
from app.api.routes import router
from app.hub import hub
from app.kmooc import kmooc
from app.photos import PhotosUnavailable
from app.scheduler import scheduler
from app.sessions import SessionsUnavailable, sessions
from app.store import store


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    # 테이블이 없으면 만든다.
    store.init()
    # 켜져 있는 동안 정해진 시각에 비교과를 수집해 테이블에 넣는다 (PROGRAM_SCHEDULE).
    # 켜질 때 가장 최근 회차가 아직 안 돌았으면 바로 수집하므로, 새 DB도 1~2분 안에 채워진다.
    # 운영에서는 꺼 두고 쿠버네티스 CronJob이 대신 수집한다 (app/collect.py).
    scheduler.start()
    # K-MOOC 강좌 목록을 미리 받아 둔다 (KMOOC_API_KEY가 있을 때만).
    kmooc.warm()
    # 다른 백엔드에 붙은 학생이 보낸 채팅을 듣는다 (Redis가 있을 때만).
    hub.start()
    yield
    hub.stop()
    scheduler.stop()


# 앱을 만들기 전에 켜야 요청을 처리하다 난 에러를 잡는다.
monitoring.start()

app = FastAPI(title="CourseFit API", version="0.1.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(router)
app.include_router(seniors.router)
app.include_router(community.router)
app.include_router(chat.router)
app.include_router(timetable.router)
app.include_router(timetable_recommend.router)
app.include_router(admin.router)


@app.exception_handler(PhotosUnavailable)
def photos_unavailable(_: Request, __: PhotosUnavailable) -> JSONResponse:
    return JSONResponse(
        status_code=503, content={"detail": "사진을 저장하거나 불러오지 못했어요. 잠시 뒤에 다시 시도해 주세요."}
    )


@app.exception_handler(SessionsUnavailable)
def sessions_unavailable(_: Request, __: SessionsUnavailable) -> JSONResponse:
    """세션을 두는 Redis에 닿지 못했다. 로그인이 풀린 것(401)과 가려서, 화면이 로그인으로 돌려보내지 않게 한다."""
    return JSONResponse(status_code=503, content={"detail": "잠시 뒤에 다시 시도해 주세요."})


@app.exception_handler(standards.Changed)
def standard_changed(_: Request, __: standards.Changed) -> JSONResponse:
    """두 관리자가 같은 기준을 함께 고쳤다. 나중에 저장한 쪽이 앞의 것을 덮어쓰지 않게 한다."""
    return JSONResponse(
        status_code=409,
        content={"detail": "다른 관리자가 먼저 저장했어요. 새로 고침한 뒤 다시 고쳐 주세요."},
    )


@app.get("/health")
def health() -> dict[str, str]:
    """살아있는지만 본다 (liveness). DB는 확인하지 않는다 — DB가 끊겼다고 앱을 재시작하면 안 되기 때문."""
    return {"status": "ok"}


@app.get("/ready")
def ready(response: Response) -> dict[str, str]:
    """요청 받을 준비가 됐는지 본다 (readiness). DB나 세션을 두는 Redis에 붙지 못하면 503으로 트래픽을 잠시 끊는다."""
    try:
        store.ping()
    except SQLAlchemyError:
        response.status_code = 503
        return {"status": "db_unavailable"}
    try:
        sessions.ping()
    except SessionsUnavailable:
        response.status_code = 503
        return {"status": "sessions_unavailable"}
    return {"status": "ready"}
