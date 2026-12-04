"""비교과 프로그램 수집 스크립트의 파싱·저장 검사. 네트워크를 쓰지 않는다.

bs4는 수집 스크립트만 쓰는 의존성이라 기본 환경에는 없다. 없으면 이 파일은 건너뛴다.
돌리려면: uv run --with beautifulsoup4 pytest tests/test_crawl_parse.py
"""

import json
from datetime import UTC, datetime
from pathlib import Path

import pytest

bs4 = pytest.importorskip("bs4")

from app import programs_crawl as crawl  # noqa: E402

FIXTURE = Path(__file__).parent / "fixtures" / "hsportal_list_sample.html"
NOW = datetime(2026, 11, 28, tzinfo=UTC)


@pytest.fixture
def soup():
    return bs4.BeautifulSoup(FIXTURE.read_text(), "html.parser")


def test_카드에서_메타데이터를_읽는다(soup):
    first, second = crawl.parse_cards(soup)
    assert (first.id, first.title) == (14252, "2026-2학기 얼라인캠퍼스 창업교육 2차")
    assert first.url == "https://hsportal.hansung.ac.kr/ko/program/all/view/14252"
    assert (first.institution, first.topic) == ("글로벌창업교육센터", None)
    assert (first.points, first.kind, first.capacity, first.tags) == (10, "개인", None, ["인재인증"])
    assert (first.apply_start, first.apply_end) == ("2026-11-16T09:00:00+09:00", "2026-11-30T00:00:00+09:00")
    assert (first.run_start, first.run_end) == ("2026-11-16T10:00:00+09:00", "2026-11-30T10:00:00+09:00")
    assert (second.institution, second.topic) == ("행정부서 글로컬협력처", "예시 주제")
    assert (second.points, second.kind, second.capacity) == (20, "팀", 40)
    # 영역 목록에서 본 카드도 전체 목록 기준 주소로 저장한다
    assert second.url == "https://hsportal.hansung.ac.kr/ko/program/all/view/14153"


def test_조회수와_신청_인원은_담지_않는다(soup):
    row = json.dumps([p.__dict__ for p in crawl.parse_cards(soup)], ensure_ascii=False)
    assert "HITS" not in row and "188" not in row


def test_쪽_번호_링크만_골라낸다(soup):
    links = crawl.find_page_links(soup, "/ko/program/all/list/all/1/1")
    assert links == {n: f"/ko/program/all/list/all/1/{n}" for n in (1, 2, 3)}
    # 지금 주소가 쪽 번호로 끝나지 않아도 끝 숫자만 다른 묶음을 찾는다
    assert crawl.find_page_links(soup, "/ko/program/all") == links


def test_끝난_지_오래된_프로그램은_뺀다(soup):
    programs = crawl.parse_cards(soup)
    assert len(crawl.keep_recent(programs, since_days=200, now=NOW)) == 2
    later = datetime(2027, 8, 1, tzinfo=UTC)
    assert crawl.keep_recent(programs, since_days=200, now=later) == []


def test_바뀐_것이_없으면_다시_쓰지_않는다(soup, tmp_path):
    out = tmp_path / "programs.json"
    programs = crawl.parse_cards(soup)
    assert crawl.save(programs, out, NOW) == "written"
    stamp = json.loads(out.read_text())["meta"]["updated_at"]
    assert crawl.save(programs, out, datetime(2026, 11, 29, tzinfo=UTC)) == "unchanged"
    assert json.loads(out.read_text())["meta"]["updated_at"] == stamp


def test_건수가_절반_아래로_줄면_덮어쓰지_않는다(soup, tmp_path):
    out = tmp_path / "programs.json"
    programs = crawl.parse_cards(soup)
    many = [crawl.Program(id=i, title=f"프로그램 {i}", url="") for i in range(10)]
    crawl.save(many, out, NOW)
    assert crawl.save(programs, out, NOW) == "refused"
    assert json.loads(out.read_text())["meta"]["count"] == 10


# ---------- 상세 화면 ----------
VIEW_FIXTURE = Path(__file__).parent / "fixtures" / "hsportal_view_sample.html"


def test_상세_화면에서_대상과_분류를_읽는다():
    detail = crawl.parse_detail(bs4.BeautifulSoup(VIEW_FIXTURE.read_text(), "html.parser"))
    assert (detail["category"], detail["subcategory"]) == ("상담·심리지원", "상담·검사")
    assert detail["department"] == "상상력교양대학 기초교양학부"
    assert detail["hashtags"] == ["글쓰기", "첨삭", "상담"]
    assert detail["target"] == "전체 학생"
    assert (detail["target_grade"], detail["target_gender"]) == ("전체 학년", "전체 성별")
    assert detail["target_department"] == "전체 학과"
    assert detail["place"] == "사고와표현 연구실(진리관 104호)"
    assert detail["summary"] == "1)글쓰기 고민 해결\n2)표현 능력 상담"
    assert detail["cover_url"] == "https://hsportal.hansung.ac.kr/attachment/view/87554/cover.jpg?ts=1788483949"
    assert detail["poster_urls"] == ["https://hsportal.hansung.ac.kr/attachment/view/87553/poster.png?ts=0"]


def test_상세_화면에서_연락처와_본문은_담지_않는다():
    detail = crawl.parse_detail(bs4.BeautifulSoup(VIEW_FIXTURE.read_text(), "html.parser"))
    stored = json.dumps(detail, ensure_ascii=False)
    assert "example.test" not in stored and "02-000-0000" not in stored and "본문은" not in stored
    assert "HITS" not in stored and "guide.png" not in stored  # 조회수와 첨부파일도 담지 않는다


def test_상세_화면의_모양이_다르면_빈_값을_돌려준다():
    assert crawl.parse_detail(bs4.BeautifulSoup("<html><body>점검 중</body></html>", "html.parser")) == {}
    bare = '<div data-module="eco" data-role="itemview"><div class="title"><h4>제목</h4></div></div>'
    detail = crawl.parse_detail(bs4.BeautifulSoup(bare, "html.parser"))
    assert detail["category"] is None and detail["target"] is None and detail["cover_url"] is None
    assert detail["hashtags"] == [] and detail["poster_urls"] == []


class FakeFetcher:
    def __init__(self):
        self.paths = []

    def get(self, path):
        self.paths.append(path)
        return bs4.BeautifulSoup(VIEW_FIXTURE.read_text(), "html.parser")


def test_읽어_둔_상세_화면은_다시_읽지_않는다(soup):
    first, second = crawl.parse_cards(soup)
    fetcher = FakeFetcher()
    assert crawl.crawl_details(fetcher, [first, second], {}, NOW) == 2
    assert first.category == "상담·심리지원" and first.detail_at == NOW.isoformat(timespec="seconds")
    previous = {p.id: json.loads(json.dumps(crawl.asdict(p))) for p in (first, second)}

    again_first, again_second = crawl.parse_cards(soup)
    again_second.apply_end = "2026-12-31T00:00:00+09:00"  # 목록의 값이 바뀐 프로그램만 다시 읽는다
    fetcher = FakeFetcher()
    assert crawl.crawl_details(fetcher, [again_first, again_second], previous, NOW) == 1
    assert fetcher.paths == [f"/ko/program/all/view/{again_second.id}"]
    assert again_first.target == "전체 학생" and again_first.detail_at == first.detail_at
