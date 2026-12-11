"""백엔드 안에서 정해진 시각에 도는 비교과 수집. 네트워크는 쓰지 않는다."""

from datetime import datetime, time, timedelta
from pathlib import Path

import bs4
import pytest

from app import collect, programs_crawl, scheduler
from app.scheduler import KST, latest_slot, parse_schedule, run_due
from app.store import store
from tests.students import load

FIXTURES = Path(__file__).parent / "fixtures"
TIMES = [time(5, 0), time(12, 0)]


@pytest.fixture(autouse=True)
def fresh_db():
    store.reset()


def at(day, hour, minute=0):
    return datetime(2026, 12, day, hour, minute, tzinfo=KST)


def test_시각_설정을_읽는다():
    assert parse_schedule(None) == TIMES
    assert parse_schedule("12:30, 5") == [time(5, 0), time(12, 30)]
    assert parse_schedule("off") == [] and parse_schedule("") == []


def test_가장_최근_회차():
    assert latest_slot(at(4, 4, 59), TIMES) == at(3, 12)  # 새벽 5시 전에는 어제 낮 회차
    assert latest_slot(at(4, 5), TIMES) == at(4, 5)
    assert latest_slot(at(4, 11, 59), TIMES) == at(4, 5)
    assert latest_slot(at(4, 23), TIMES) == at(4, 12)


def test_한_회차는_한_번만_돈다():
    calls = []

    def job():
        calls.append(1)
        return "3건 반영"

    assert run_due(at(4, 5, 1), TIMES, job) == "ok"
    assert run_due(at(4, 5, 30), TIMES, job) is None  # 같은 회차: 다시 켜지거나 다른 백엔드가 불러도 돌지 않는다
    assert run_due(at(4, 12, 0), TIMES, job) == "ok"  # 다음 회차
    assert len(calls) == 2
    runs = store.job_runs("programs")
    assert [(r["slot"], r["status"], r["detail"]) for r in runs] == [
        ("2026-12-04T12:00+09:00", "ok", "3건 반영"),
        ("2026-12-04T05:00+09:00", "ok", "3건 반영"),
    ]
    assert all(r["finished_at"] for r in runs)


def test_꺼져_있던_동안_지나간_회차는_가장_최근_것만_따라잡는다():
    calls = []
    run_due(at(7, 9, 0), TIMES, lambda: calls.append(1) or "ok")  # 며칠 꺼져 있다가 아침 9시에 켜짐
    assert len(calls) == 1 and store.job_runs("programs")[0]["slot"] == "2026-12-07T05:00+09:00"


def test_실패해도_멈추지_않고_기록한다():
    def broken():
        raise RuntimeError("학교 사이트 점검 중")

    assert run_due(at(4, 5, 0), TIMES, broken) == "failed"
    run = store.job_runs("programs")[0]
    assert run["status"] == "failed" and "점검 중" in run["detail"]
    assert run_due(at(4, 5, 10), TIMES, broken) is None  # 실패한 회차를 계속 두드리지 않는다


def test_예약이_꺼져_있으면_돌지_않는다():
    assert run_due(at(4, 5, 0), [], lambda: "x") is None
    assert store.job_runs("programs") == []


class FakeFetcher:
    paths: list[str] = []

    def __init__(self, delay, contact):
        pass

    def get(self, path):
        FakeFetcher.paths.append(path)
        return bs4.BeautifulSoup((FIXTURES / "hsportal_view_sample.html").read_text(), "html.parser")


def test_수집한_프로그램을_DB에_넣고_읽은_상세는_다시_읽지_않는다(monkeypatch):
    cards = bs4.BeautifulSoup((FIXTURES / "hsportal_list_sample.html").read_text(), "html.parser")
    monkeypatch.setattr(programs_crawl, "Fetcher", FakeFetcher)
    monkeypatch.setattr(programs_crawl, "crawl", lambda fetcher, max_pages: programs_crawl.parse_cards(cards))
    FakeFetcher.paths = []
    now = at(3, 12)
    assert scheduler.update_programs(now=now) == "2건 반영, 상세 화면 2건을 새로 읽음, 오래된 0건을 지움"
    rows = store.programs()
    assert len(rows) == 2 and rows[0]["category"] == "상담·심리지원" and rows[0]["detail_at"]
    assert len(FakeFetcher.paths) == 2
    # 두 번째에는 DB에 있는 값을 그대로 쓴다
    assert scheduler.update_programs(now=now) == "2건 반영, 상세 화면 0건을 새로 읽음, 오래된 0건을 지움"
    assert len(FakeFetcher.paths) == 2


def test_운영이_끝난_지_오래된_프로그램은_지우되_담은_것은_남긴다():
    def row(pid, run_end):
        return {"id": pid, "title": f"프로그램 {pid}", "url": f"https://example.test/{pid}", "run_end": run_end}

    store.sync_programs(
        [
            row(1, "2026-05-01T18:00:00+09:00"),  # 오래전에 끝남
            row(2, "2026-05-01T18:00:00+09:00"),  # 오래전에 끝났지만 담아 둠
            row(3, "2026-11-20T18:00:00+09:00"),  # 끝난 지 얼마 안 됨
            row(4, None),  # 끝나는 날을 모름
        ]
    )
    store.upsert_student(load()["2471002"])  # 담으려면 학생 자리가 있어야 한다
    store.set_program_saved("2471002", 2, True)
    cutoff = at(3, 12) - timedelta(days=scheduler.KEEP_DAYS)
    assert store.prune_programs(cutoff) == 1
    assert [p["id"] for p in store.programs()] == [2, 3, 4]
    assert store.saved_programs("2471002") == {2}


def test_아무것도_수집되지_않으면_DB를_건드리지_않는다(monkeypatch):
    monkeypatch.setattr(programs_crawl, "Fetcher", FakeFetcher)
    monkeypatch.setattr(programs_crawl, "crawl", lambda fetcher, max_pages: [])
    with pytest.raises(RuntimeError):
        scheduler.update_programs()
    assert store.programs() == []


@pytest.mark.parametrize(("result", "code"), [("ok", 0), (None, 0), ("failed", 1)])
def test_한_번만_수집하는_명령은_실패를_종료_코드로_알린다(monkeypatch, result, code):
    monkeypatch.setattr(collect.monitoring, "start", lambda: None)
    monkeypatch.setattr(scheduler, "run_due", lambda now, times: result)
    assert collect.main() == code
