"""백엔드가 켜져 있는 동안 정해진 시각에 비교과 프로그램을 수집해 DB에 넣는다.

- 시각은 PROGRAM_SCHEDULE로 정한다 (기본 "05:00,12:00", 한국 시간). "off"면 돌지 않는다.
- 꺼져 있던 동안 지나간 회차는 켜질 때 가장 최근 것 하나만 따라잡는다.
- 한 회차는 한 번만 돈다. 백엔드가 여러 개 떠 있거나 다시 켜져도 DB의 실행 기록(job_run)으로 막는다.
- 실패해도 백엔드는 멈추지 않는다. 기록에 실패 이유를 남기고 다음 회차를 기다린다.
"""

import logging
import os
import threading
from dataclasses import asdict
from datetime import datetime, time, timedelta, timezone

import sentry_sdk
from sentry_sdk.crons import monitor

from app import monitoring, programs_crawl
from app.store import store

log = logging.getLogger("uvicorn.error")
KST = timezone(timedelta(hours=9))
JOB = "programs"
DEFAULT_SCHEDULE = "05:00,12:00"
KEEP_DAYS = 180  # 운영이 끝난 뒤 이 날수가 지난 프로그램은 지운다 (담아 둔 것은 남긴다)
CHECK_SECONDS = 60  # 시계를 이 간격으로 본다. 컴퓨터가 잠들었다 깨어나도 놓치지 않는다.


def parse_schedule(text: str | None) -> list[time]:
    """ "05:00,12:00" 같은 글자를 시각 목록으로. "off"나 빈 값이면 빈 목록."""
    value = (text if text is not None else DEFAULT_SCHEDULE).strip().lower()
    if value in ("", "off", "none", "false"):
        return []
    times = []
    for part in value.split(","):
        hour, _, minute = part.strip().partition(":")
        times.append(time(int(hour), int(minute or 0)))
    return sorted(set(times))


def latest_slot(now: datetime, times: list[time]) -> datetime:
    """지금 시각 이전의 가장 가까운 회차."""
    local = now.astimezone(KST)
    today = [datetime.combine(local.date(), t, tzinfo=KST) for t in times]
    passed = [slot for slot in today if slot <= local]
    if passed:
        return passed[-1]
    return datetime.combine(local.date() - timedelta(days=1), times[-1], tzinfo=KST)


def update_programs(delay: float = 1.5, now: datetime | None = None) -> str:
    """학교 사이트에서 비교과 프로그램을 읽어 DB에 넣고, 오래된 것을 지운다. 돌려주는 값: 한 줄 요약."""
    now = now or datetime.now(KST)
    contact = os.environ.get("CRAWL_CONTACT", "contact: see repository")
    fetcher = programs_crawl.Fetcher(delay, contact)
    programs = programs_crawl.crawl(fetcher, max_pages=40)
    if not programs:
        # 화면 구조가 바뀌었거나 사이트가 점검 중일 수 있다. 빈 결과로 덮어쓰지 않는다.
        raise RuntimeError("수집된 프로그램이 없어요")
    # 이미 읽은 프로그램의 상세 화면은 다시 읽지 않는다 (DB에 있는 값을 그대로 쓴다)
    previous = {row["id"]: row for row in store.programs()}
    read = programs_crawl.crawl_details(fetcher, programs, previous, now)
    count = store.sync_programs([asdict(p) for p in programs])
    pruned = store.prune_programs(now - timedelta(days=KEEP_DAYS))
    return f"{count}건 반영, 상세 화면 {read}건을 새로 읽음, 오래된 {pruned}건을 지움"


def run_due(now: datetime, times: list[time], job=update_programs) -> str | None:
    """돌 때가 된 회차가 있고 아직 아무도 안 돌렸으면 돌린다. 돌렸으면 결과(ok/failed)를 돌려준다."""
    if not times:
        return None
    slot = latest_slot(now, times).isoformat(timespec="minutes")
    if not store.claim_job(JOB, slot):
        return None
    try:
        config = monitoring.cron_config(times)
        if config:
            with monitor(monitor_slug="programs-crawl", monitor_config=config):
                detail = job()
        else:
            detail = job()
    except Exception as error:  # 어떤 이유로 실패하든 백엔드는 계속 돌아야 한다
        sentry_sdk.capture_exception(error)
        store.finish_job(JOB, slot, "failed", f"{type(error).__name__}: {error}")
        log.warning("비교과 수집 실패 (%s): %s", slot, error)
        return "failed"
    store.finish_job(JOB, slot, "ok", detail)
    log.info("비교과 수집 (%s): %s", slot, detail)
    return "ok"


class Scheduler:
    """백엔드가 시작할 때 켜고 끝날 때 끄는 배경 스레드."""

    def __init__(self) -> None:
        self.times = parse_schedule(os.environ.get("PROGRAM_SCHEDULE"))
        self._stop = threading.Event()
        self._thread: threading.Thread | None = None

    def start(self) -> None:
        if not self.times or self._thread:
            return
        self._thread = threading.Thread(target=self._loop, name="program-scheduler", daemon=True)
        self._thread.start()
        when = ", ".join(t.strftime("%H:%M") for t in self.times)
        log.info("비교과 수집 예약: 매일 %s (한국 시간)", when)

    def stop(self) -> None:
        self._stop.set()

    def _loop(self) -> None:
        handled: str | None = None  # 이미 살펴본 회차. 같은 회차로 DB를 계속 두드리지 않는다.
        while not self._stop.is_set():
            now = datetime.now(KST)
            slot = latest_slot(now, self.times).isoformat(timespec="minutes")
            if slot != handled:
                try:
                    run_due(now, self.times)
                    handled = slot
                except Exception as error:  # DB가 잠깐 안 될 때: 다음 확인 때 다시 본다
                    log.warning("비교과 수집 예약 확인 실패: %s", error)
            self._stop.wait(CHECK_SECONDS)


scheduler = Scheduler()
