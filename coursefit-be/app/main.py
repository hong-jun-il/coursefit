from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.exc import SQLAlchemyError

from app.api import seniors
from app.api.routes import router
from app.catalog import get_catalog
from app.scheduler import scheduler
from app.sessions import SessionsUnavailable, sessions
from app.store import store


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    # 테이블이 없으면 만든다.
    store.init()
    # 수집 파일의 비교과 프로그램을 테이블에 옮겨 담는다.
    store.sync_programs(get_catalog().programs)
    # 켜져 있는 동안 정해진 시각에 비교과를 다시 수집한다 (PROGRAM_SCHEDULE).
    scheduler.start()
    yield
    scheduler.stop()


app = FastAPI(title="CourseFit API", version="0.1.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(router)
app.include_router(seniors.router)


@app.exception_handler(SessionsUnavailable)
def sessions_unavailable(_: Request, __: SessionsUnavailable) -> JSONResponse:
    """세션을 두는 Redis에 닿지 못했다. 로그인이 풀린 것(401)과 가려서, 화면이 로그인으로 돌려보내지 않게 한다."""
    return JSONResponse(status_code=503, content={"detail": "잠시 뒤에 다시 시도해 주세요."})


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
