"""정해진 시각에 학교 사이트를 읽어 DB에 넣는다: 비교과 프로그램과 개설 강의.

- 비교과는 백엔드가 켜져 있는 동안 돈다. 시각은 PROGRAM_SCHEDULE로 정한다 (기본 "05:00,12:00", 한국 시간).
  "off"면 돌지 않는다.
- 개설 강의는 운영의 CronJob만 돌린다 (app/collect.py lectures). 한 번에 학교에 110번쯤 요청하는 일이라,
  개발할 때 백엔드를 켤 때마다 돌지 않게 하려는 것이다.
- 꺼져 있던 동안 지나간 회차는 켜질 때 가장 최근 것 하나만 따라잡는다.
- 한 회차는 한 번만 돈다. 백엔드가 여러 개 떠 있거나 다시 켜져도 DB의 실행 기록(job_run)으로 막는다.
- 개설 강의는 하루에 한 번만 성공하면 된다. 첫 회차가 실패하면 다음 회차가 다시 하고, 이미 성공했으면 건너뛴다.
  학교가 요청을 막았으면 그날은 더 하지 않는다. 알림은 마지막 회차까지 실패했을 때와 막혔을 때만 보낸다.
- 실패해도 백엔드는 멈추지 않는다. 기록에 실패 이유를 남기고 다음 회차를 기다린다.
"""

import logging
import os
import threading
from collections.abc import Callable
from contextlib import AbstractContextManager, nullcontext
from dataclasses import asdict, dataclass
from datetime import datetime, time, timedelta, timezone
from typing import Any

import sentry_sdk
from sentry_sdk.crons import monitor

from app import lectures_crawl, monitoring, programs_crawl
from app.catalog import get_catalog
from app.lectures import LecturesRejected, build, has_time
from app.store import store

log = logging.getLogger("uvicorn.error")
KST = timezone(timedelta(hours=9))
DEFAULT_SCHEDULE = "05:00,12:00"
KEEP_DAYS = 180  # 운영이 끝난 뒤 이 날수가 지난 프로그램은 지운다 (담아 둔 것은 남긴다)
CHECK_SECONDS = 60  # 시계를 이 간격으로 본다. 컴퓨터가 잠들었다 깨어나도 놓치지 않는다.


def parse_schedule(text: str | None, default: str = DEFAULT_SCHEDULE) -> list[time]:
    """ "05:00,12:00" 같은 글자를 시각 목록으로. "off"나 빈 값이면 빈 목록."""
    value = (text if text is not None else default).strip().lower()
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


def current_term(now: datetime) -> str:
    """받을 학기. 1~6월은 1학기, 7~12월은 2학기다. 수강신청 철(1~3월, 7~9월)에는 곧 시작할 학기가 된다."""
    local = now.astimezone(KST)
    return f"{local.year}-{1 if local.month <= 6 else 2}"


def update_lectures(now: datetime | None = None, confirmed: bool = False) -> str:
    """학교의 강의시간표에서 이번 학기를 받아 DB에 넣는다. 돌려주는 값: 한 줄 요약.

    강의가 있던 전공이 비면 넣지 않는다. 정말 없어진 것을 사람이 확인했으면 confirmed로 한 번 돌린다 (docs/database.md).
    """
    now = now or datetime.now(KST)
    term = current_term(now)
    contact = os.environ.get("CRAWL_CONTACT", "contact: see repository")
    data = lectures_crawl.crawl(lectures_crawl.Fetcher(contact), term)
    if not any(major["courses"] for major in data["majors"]) and not store.has_lectures(term):
        return f"{term}: 아직 강의시간표가 나오지 않았음"
    new = build(data, get_catalog())
    result = store.sync_lectures(new, confirmed)
    summary = (
        f"{term}: 분반 {result['saved']}개 반영, 목록에서 빠진 {result['closed']}개, 읽지 못한 {result['problems']}개"
    )
    if not result["before"]:  # 비교할 직전 수집이 없어, 빠진 전공이 있어도 알 수 없다. 사람이 한 번 본다
        empty = sum(not keys for keys in new.received.values())
        text = (
            f"전공 {len(new.majors)}개(강의 없는 전공 {empty}개), 분반 {len(new.rows)}개\n"
            f"시간 없는 분반 {sum(not has_time(row) for row in new.rows)}개, "
            f"교수 없는 분반 {sum(not row['professor'] for row in new.rows)}개"
        )
        _alert_saved(term, now, text, f"lectures-first {term}", "[확인] 강의 수집: 새 학기 첫 저장")
    if result["shrunk"]:
        text = "\n".join(["강의가 많이 줄어든 전공이 있습니다.", *result["shrunk"]])
        _alert_saved(term, now, text, f"lectures-shrunk {now:%Y-%m-%d}")
        summary += "\n" + text
    if new.problems:
        unread = [f"- {code} {section}분반: {reason}" for (code, section), reason in new.problems.items()]
        text = "\n".join(["읽지 못한 분반은 이전 값을 그대로 두었습니다.", *unread])
        # 같은 분반을 계속 못 읽는 동안에는 한 문제로 묶는다. 날마다 같은 알림이 오면 새 문제를 놓친다
        _alert_saved(term, now, text, f"lectures-unread {term} {sorted(new.problems)}")
        summary += "\n" + text
    return summary


def _when(moment: datetime) -> str:
    local = moment.astimezone(KST)
    return f"{local.month}월 {local.day}일 {local:%H:%M}"


def _alert_saved(
    term: str, now: datetime, text: str, key: str, title: str = "[주의] 강의 수집: 저장함, 확인 필요"
) -> None:
    monitoring.alert(f"{title}\n{term} · {_when(now)}\n\n{text}", key)


@dataclass(frozen=True)
class Job:
    name: str  # job_run에 남는 이름
    label: str
    env: str  # 시각을 정하는 환경 변수
    default: str
    run: Callable[[], str]
    monitor: str  # Sentry의 예약 감시 이름
    daily: bool = False  # 하루에 한 번만 성공하면 된다. 나머지 회차는 실패했을 때 다시 하려는 것이다


PROGRAMS = Job("programs", "비교과", "PROGRAM_SCHEDULE", DEFAULT_SCHEDULE, update_programs, "programs-crawl")
LECTURES = Job(
    "lectures", "강의", "LECTURE_SCHEDULE", "04:30,05:30,06:30", update_lectures, "lectures-crawl", daily=True
)
JOBS = {job.name: job for job in (PROGRAMS, LECTURES)}


def _watched(job: Job, times: list[time]) -> AbstractContextManager[Any]:
    """Sentry의 예약 감시에 시작과 끝을 알린다. 감시할 수 없는 시각이면 아무것도 하지 않는다."""
    config = monitoring.cron_config(times)
    return monitor(monitor_slug=job.monitor, monitor_config=config) if config else nullcontext()


def _done_today(job: Job, slot: str) -> bool:
    """그날 이미 성공했거나, 학교가 막아서 그만두기로 했는지."""
    runs = store.job_runs(job.name)
    return any(run["slot"][:10] == slot[:10] and run["status"] in ("ok", "blocked") for run in runs)


def _alert_failure(job: Job, slot: datetime, error: Exception) -> None:
    blocked = isinstance(error, lectures_crawl.CrawlBlocked)
    if isinstance(error, (lectures_crawl.CrawlFailed, LecturesRejected)):
        reason = str(error)
    else:  # 예상하지 못한 에러의 메시지에는 무엇이 들어 있을지 모른다
        reason = f"예상하지 못한 오류입니다. ({type(error).__name__}) 자세한 내용은 파드 로그에 있습니다."
    end = "오늘은 다시 시도하지 않습니다." if blocked else "오늘의 마지막 시도까지 실패했습니다."
    monitoring.alert(
        f"[오류] {job.label} 수집: 저장하지 않음\n{_when(slot)} 회차\n\n{reason}\n\n"
        f"이전 데이터를 그대로 두었습니다. {end}",
        f"{job.name}-failed {slot:%Y-%m-%d}",
        error,
    )


def run_due(now: datetime, times: list[time], run: Callable[[], str] | None = None, job: Job = PROGRAMS) -> str | None:
    """돌 때가 된 회차가 있고 아직 아무도 안 돌렸으면 돌린다. 돌렸으면 결과(ok/failed)를 돌려준다."""
    run = run or job.run
    if not times:
        return None
    start = latest_slot(now, times)
    slot = start.isoformat(timespec="minutes")
    if job.daily and _done_today(job, slot):
        with _watched(job, times):  # 할 일이 없었을 뿐이다. 알리지 않으면 Sentry가 안 돈 것으로 본다
            return None
    if not store.claim_job(job.name, slot):
        return None
    detail, failure = "", None
    try:
        with _watched(job, times):
            try:
                detail = run()
            except Exception as error:
                if not job.daily:
                    raise
                # 다음 회차가 다시 한다. 예약 감시에는 돌았다고만 알리고, 실패는 아래에서 따로 알린다
                failure = error
    except Exception as error:  # 어떤 이유로 실패하든 백엔드는 계속 돌아야 한다
        failure = error
    if failure:
        blocked = isinstance(failure, lectures_crawl.CrawlBlocked)
        if not job.daily:
            sentry_sdk.capture_exception(failure)
        elif blocked or start.time() == times[-1]:
            _alert_failure(job, start, failure)
        store.finish_job(job.name, slot, "blocked" if blocked else "failed", f"{type(failure).__name__}: {failure}")
        log.warning("%s 수집 실패 (%s): %s", job.label, slot, failure)
        return "failed"
    store.finish_job(job.name, slot, "ok", detail)
    log.info("%s 수집 (%s): %s", job.label, slot, detail)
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
