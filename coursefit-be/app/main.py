from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, Response
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.exc import SQLAlchemyError

from app.api.routes import router
from app.catalog import get_catalog
from app.scheduler import scheduler
from app.store import store


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    # 테이블이 없으면 만들고, 비어 있으면 개발용 시드 학생을 넣는다.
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


@app.get("/health")
def health() -> dict[str, str]:
    """살아있는지만 본다 (liveness). DB는 확인하지 않는다 — DB가 끊겼다고 앱을 재시작하면 안 되기 때문."""
    return {"status": "ok"}


@app.get("/ready")
def ready(response: Response) -> dict[str, str]:
    """요청 받을 준비가 됐는지 본다 (readiness). DB에 붙지 못하면 503으로 트래픽을 잠시 끊는다."""
    try:
        store.ping()
    except SQLAlchemyError:
        response.status_code = 503
        return {"status": "db_unavailable"}
    return {"status": "ready"}
