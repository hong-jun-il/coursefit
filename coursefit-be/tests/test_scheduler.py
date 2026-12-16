"""백엔드 안에서 정해진 시각에 도는 비교과 수집. 네트워크는 쓰지 않는다."""

from datetime import datetime, time, timedelta
from pathlib import Path

import bs4
import pytest

from app import collect, lectures_crawl, programs_crawl, scheduler
from app.lectures import LecturesRejected
from app.scheduler import KST, latest_slot, parse_schedule, run_due
from app.store import store
from tests.students import load

FIXTURES = Path(__file__).parent / "fixtures"
TIMES = [time(5, 0), time(12, 0)]
EARLY = [time(4, 30), time(5, 30), time(6, 30)]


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
    asked = []
    monkeypatch.setattr(scheduler, "run_due", lambda now, times, job: asked.append((job.name, times)) or result)
    assert collect.main() == code and collect.main("lectures") == code
    assert asked == [("programs", TIMES), ("lectures", EARLY)]


# ---------- 개설 강의 ----------
def lectures(count, classroom="공학관101  월1~2"):
    row = {"kwamokname": "가상 과목", "isugubun": "전선", "hakjum": "3", "juya": "주", "bunban": "A", "haknean": "3"}
    row |= {"haknean_limit": "", "prof": "김가상", "plan": "", "bigo": "", "kwamok_gubun": "대면수업"}
    return [{**row, "kwamokcode": f"T{i:03}", "classroom": classroom} for i in range(count)]


def school(monkeypatch, courses):
    """학교 대신 courses를 돌려준다. 물어본 학기를 모은다."""
    asked = []

    def crawl(fetcher, term):
        asked.append(term)
        return {"semester": term, "majors": [{"code": "V021", "name": "모바일소프트웨어트랙", "courses": courses}]}

    monkeypatch.setattr(lectures_crawl, "crawl", crawl)
    return asked


def test_강의는_1월부터_1학기_7월부터_2학기를_받는다():
    days = {(2027, 1, 1): "2027-1", (2027, 6, 30): "2027-1", (2027, 7, 1): "2027-2", (2026, 12, 31): "2026-2"}
    for day, term in days.items():
        assert scheduler.current_term(datetime(*day, 4, 30, tzinfo=KST)) == term


def test_강의를_받아_DB에_넣는다(monkeypatch):
    asked = school(monkeypatch, lectures(3))
    summary = "2026-2: 분반 3개 반영, 목록에서 빠진 0개, 읽지 못한 0개"
    assert scheduler.update_lectures(at(16, 4, 30)) == summary
    assert asked == ["2026-2"] and store.has_lectures("2026-2")


def test_아직_안_나온_학기는_실패가_아니고_나왔던_강의가_사라지면_실패다(monkeypatch):
    school(monkeypatch, [])
    assert "아직" in scheduler.update_lectures(at(16, 4, 30))
    school(monkeypatch, lectures(3))
    scheduler.update_lectures(at(16, 4, 30))
    school(monkeypatch, [])
    with pytest.raises(LecturesRejected):
        scheduler.update_lectures(at(17, 4, 30))


def test_읽지_못한_분반이_있으면_넣고_나서_알린다(monkeypatch):
    sent = []
    monkeypatch.setattr(scheduler.sentry_sdk, "capture_exception", sent.append)
    school(monkeypatch, lectures(150))
    scheduler.update_lectures(at(15, 4, 30))
    assert len(sent) == 1 and str(sent.pop()) == (
        "[확인] 강의 수집: 새 학기 첫 저장\n2026-2 · 12월 15일 04:30\n\n"
        "전공 1개(강의 없는 전공 0개), 분반 150개\n시간 없는 분반 0개, 교수 없는 분반 0개"
    )
    school(monkeypatch, [*lectures(150)[1:], *lectures(1, classroom="공학관101 월0")])
    assert "읽지 못한 1개" in scheduler.update_lectures(at(16, 4, 30))
    assert len(sent) == 1 and "저장함, 확인 필요\n2026-2 · 12월 16일 04:30" in str(sent[0])
    assert "- T000 A분반: 모르는 교시: 0" in str(sent[0])


def attempts(monkeypatch, *results):
    """04:30, 05:30, 06:30에 차례로 돌린다. 돌려주는 값: 회차마다의 결과, 실제로 돈 횟수, 보낸 알림."""
    sent, left = [], list(results)
    monkeypatch.setattr(scheduler.sentry_sdk, "capture_exception", lambda e: sent.append(str(e)))

    def job():
        result = left.pop(0)
        if isinstance(result, Exception):
            raise result
        return result

    done = [run_due(at(16, hour, 30), EARLY, job, scheduler.LECTURES) for hour in (4, 5, 6)]
    return done, len(results) - len(left), sent


def test_강의는_실패하면_다시_하고_성공하면_그날은_그만한다(monkeypatch):
    failed = lectures_crawl.CrawlFailed("받지 못했습니다.")
    assert attempts(monkeypatch, failed, "넣음", "남음") == (["failed", "ok", None], 2, [])
    assert [r["status"] for r in store.job_runs("lectures")] == ["ok", "failed"]
    assert run_due(at(17, 4, 30), EARLY, lambda: "다음 날", scheduler.LECTURES) == "ok"


def test_강의는_세_번_모두_실패했을_때_한_번만_알린다(monkeypatch):
    done, ran, sent = attempts(monkeypatch, *[LecturesRejected("강의가 있던 전공이 비었습니다.")] * 3)
    assert (done, ran, len(sent)) == (["failed"] * 3, 3, 1)
    assert "12월 16일 06:30 회차\n\n강의가 있던 전공이 비었습니다." in sent[0] and "마지막 시도" in sent[0]


def test_학교가_막으면_바로_알리고_그날은_다시_하지_않는다(monkeypatch):
    done, ran, sent = attempts(monkeypatch, lectures_crawl.CrawlBlocked("학교가 요청을 막았습니다."), "남음")
    assert (done, ran, len(sent)) == (["failed", None, None], 1, 1)
    assert store.job_runs("lectures")[0]["status"] == "blocked" and "다시 시도하지 않습니다" in sent[0]


def test_강의와_비교과의_회차는_따로_센다():
    assert run_due(at(4, 5), TIMES, lambda: "비교과") == "ok"
    assert run_due(at(4, 5), TIMES, lambda: "강의", scheduler.LECTURES) == "ok"
    assert store.job_runs("lectures")[0]["detail"] == "강의"
