"""자동 작업 (시안 A7, A8): 정해진 시각에 도는 작업과 실행 기록. 전체 관리자만 본다.

학교 사이트를 읽는 두 수집은 여기서 돌리지 않는다. 사진 정리만 지금 돌릴 수 있다.
"""

import re
from datetime import datetime, timedelta
from typing import Annotated, Any

from fastapi import APIRouter

from app import clean_photos, scheduler
from app.admin import Admin
from app.api.admin.deps import allow
from app.store import KST, store

router = APIRouter(prefix="/jobs")
MasterDep = Annotated[Admin, allow("jobs")]
SHOWN = 60  # 보여줄 실행 기록의 수
STUCK = timedelta(hours=1)  # 이만큼 지나도 끝나지 않은 것은 중간에 꺼진 것으로 본다
# 사람이 읽으라고 쓴 실패 이유. 그 밖의 오류는 종류만 적혀 있어 화면에 보이지 않는다
WRITTEN = ("LecturesRejected", "CrawlFailed", "CrawlBlocked")


def _jobs() -> list[dict[str, Any]]:
    crawls = [
        {"name": job.name, "label": f"{job.label} 수집", "times": job.default.split(","), "runnable": False}
        for job in scheduler.JOBS.values()
    ]
    photos = {"name": clean_photos.JOB, "label": "사진 정리", "times": [clean_photos.SCHEDULE], "runnable": True}
    return [*crawls, photos]


def _result(run: dict[str, Any]) -> dict[str, Any]:
    """기록에 적힌 글(app/scheduler.py, app/clean_photos.py)에서 화면에 보일 숫자를 꺼낸다."""
    detail = run["detail"] or ""
    note = None
    if run["status"] in ("failed", "blocked"):
        # "오류 이름: 까닭". 사진 정리는 오류 이름만 적는다
        found = re.fullmatch(r"([A-Za-z]\w*)(?:: (.*))?", detail, re.DOTALL)
        if found:
            detail = (found[2] or "") if found[1] in WRITTEN else ""
        lines = detail.splitlines()
        # 일부만 지운 사진 정리는 첫 줄에 지운 것을 적는다. 못 지운 줄이 까닭이다
        note = next((line for line in lines if "못함" in line), lines[0] if lines else None)

    def number(pattern: str) -> int | None:
        hit = re.search(pattern, detail)
        return int(hit[1]) if hit else None

    majors = [
        {"name": name, "before": int(before), "after": int(after)}
        for name, before, after in re.findall(r"^- (.+): (\d+)개 → (\d+)개", detail, re.MULTILINE)
    ]
    return {
        "saved": number(r"(\d+)(?:건|개) 반영"),
        "photos": number(r"사진 (\d+)장, 숨긴 글"),
        "posts": number(r"숨긴 글 (\d+)개"),
        "unread": number(r"읽지 못한 (\d+)개") or 0,  # 읽지 못해 이전 값을 그대로 둔 분반
        "majors": majors,  # 강의가 없어졌거나 많이 줄어든 전공
        "note": note,  # 실패한 까닭
    }


def _status(run: dict[str, Any], result: dict[str, Any]) -> str:
    """running | ok | check(저장은 했지만 확인 필요) | failed | blocked(학교가 막음)."""
    if run["status"] == "running" and datetime.fromisoformat(run["started_at"]) < datetime.now(KST) - STUCK:
        return "failed"
    needs_look = bool(result["majors"] or result["unread"])
    return "check" if run["status"] == "ok" and needs_look else run["status"]


def _seconds(run: dict[str, Any]) -> int | None:
    if run["finished_at"] is None:
        return None
    started, finished = (datetime.fromisoformat(run[key]) for key in ("started_at", "finished_at"))
    return round((finished - started).total_seconds())


@router.get("")
def jobs(_: MasterDep) -> dict[str, Any]:
    found = _jobs()
    runs = [(job, run, _result(run)) for job in found for run in store.job_runs(job["name"], SHOWN)]
    runs.sort(key=lambda r: r[1]["started_at"], reverse=True)
    return {
        "jobs": found,
        "runs": [
            {
                "id": f"{run['name']} {run['slot']}",
                "job": job["name"],
                "label": job["label"],
                "at": run["started_at"],
                "status": _status(run, result),
                "seconds": _seconds(run),
                **result,
            }
            for job, run, result in runs[:SHOWN]
        ],
    }


@router.post("/photos/run")
def run_photos(_: MasterDep) -> dict[str, bool]:
    """쓰지 않는 사진을 지금 정리한다."""
    return {"ok": clean_photos.run()}
