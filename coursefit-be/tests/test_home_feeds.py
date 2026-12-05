"""홈 아래쪽: 비교과 프로그램 목록과 담기, 학사공지."""

from datetime import datetime

import pytest
from fastapi.testclient import TestClient

from app import notices
from app.main import app
from app.rules import programs
from app.store import store
from tests.students import sign_in

NOW = datetime(2026, 12, 3, 18, 0, tzinfo=programs.KST)


def program(pid, apply_start, apply_end, points=10):
    return {
        "id": pid,
        "title": f"프로그램 {pid}",
        "url": f"https://example.test/{pid}",
        "institution": "행정부서 교육혁신처",
        "points": points,
        "apply_start": apply_start,
        "apply_end": apply_end,
        "run_start": None,
        "run_end": None,
    }


PROGRAMS = [
    program(1, "2026-11-01T00:00:00+09:00", "2026-12-03T23:00:00+09:00"),  # 오늘 마감
    program(2, "2026-11-01T00:00:00+09:00", "2026-12-09T09:00:00+09:00"),  # D-6
    program(3, "2026-11-01T00:00:00+09:00", "2026-12-20T09:00:00+09:00"),  # D-17
    program(4, "2026-12-10T00:00:00+09:00", "2026-12-20T09:00:00+09:00"),  # 아직 신청 전
    program(5, "2026-10-01T00:00:00+09:00", "2026-11-30T09:00:00+09:00"),  # 마감 지남
    program(6, None, None),  # 기간을 모름
]


def test_신청_가능한_프로그램만_마감_빠른_순으로():
    rows = programs.listing(PROGRAMS, NOW, set())
    assert [(r["id"], r["d_day"]) for r in rows] == [(1, 0), (2, 6), (3, 17)]
    assert [r["id"] for r in programs.listing(PROGRAMS, NOW, set(), "closing")] == [1, 2]


def test_담은_것은_마감이_지나도_보인다():
    rows = programs.listing(PROGRAMS, NOW, {5, 2}, "saved")
    assert [(r["id"], r["open"], r["saved"]) for r in rows] == [(5, False, True), (2, True, True)]


def test_마감일은_한국_날짜로_센다():
    late = datetime(2026, 12, 2, 23, 30, tzinfo=programs.KST)  # UTC로는 아직 12월 2일 오후
    assert programs.d_day(PROGRAMS[0], late) == 1
    assert programs.d_day(PROGRAMS[5], late) is None


def test_담은_프로그램의_포인트는_학기_상한에서_자르고_끝난_것은_세지_않는다():
    def running(pid, points, run_start, run_end):
        return {**program(pid, None, None, points), "run_start": run_start, "run_end": run_end}

    rows = [
        running(1, 150, "2026-12-10T10:00:00+09:00", "2026-12-10T12:00:00+09:00"),  # 2026-2학기
        running(2, 100, "2027-01-15T10:00:00+09:00", "2027-01-15T12:00:00+09:00"),  # 겨울방학: 2026-2학기로 센다
        running(3, 50, "2027-03-10T10:00:00+09:00", "2027-03-10T12:00:00+09:00"),  # 2027-1학기
        running(4, 80, "2026-11-01T10:00:00+09:00", "2026-11-01T12:00:00+09:00"),  # 이미 끝남
        running(5, 30, "2026-12-01T10:00:00+09:00", "2026-12-20T12:00:00+09:00"),  # 담지 않음
        running(6, 0, "2026-12-11T10:00:00+09:00", "2026-12-11T12:00:00+09:00"),  # 포인트가 없음
    ]
    assert programs.saved_points(rows, {1, 2, 3, 4, 6}, NOW, 200) == {"points": 250, "count": 3}
    assert programs.saved_points(rows, {1}, NOW, 200) == {"points": 150, "count": 1}
    assert programs.saved_points(rows, set(), NOW, 200) == {"points": 0, "count": 0}


@pytest.fixture
def client(monkeypatch):
    store.reset()
    wide = [program(i, "2000-01-01T00:00:00+09:00", f"2099-01-0{i}T00:00:00+09:00") for i in (1, 2, 3)]
    store.sync_programs(wide)
    H.clear()
    H.update(sign_in("2471002"))
    return TestClient(app)


H: dict[str, str] = {}  # client가 테스트마다 새 세션으로 채운다


def test_프로그램을_담고_뺀다(client):
    first = client.get("/api/programs", headers=H).json()
    assert first["points"] == {"earned": 520, "required": 800, "short": 280, "saved": 0, "saved_count": 0}
    assert [(i["id"], i["saved"]) for i in first["items"]] == [(1, False), (2, False), (3, False)]
    assert client.put("/api/programs/2/saved", headers=H, json={"saved": True}).json() == {"id": 2, "saved": True}
    client.put("/api/programs/2/saved", headers=H, json={"saved": True})  # 두 번 담아도 하나다
    # 담은 프로그램의 포인트가 비교과 포인트와 홈의 졸업요건에 함께 나온다
    assert client.get("/api/programs", headers=H).json()["points"]["saved"] == 10
    assert [i["id"] for i in client.get("/api/programs?filter=saved", headers=H).json()["items"]] == [2]
    # 다른 학생의 목록에는 영향이 없다
    other = client.get("/api/programs?filter=saved", headers=sign_in("2171001")).json()
    assert other["items"] == []
    client.put("/api/programs/2/saved", headers=H, json={"saved": False})
    assert client.get("/api/programs?filter=saved", headers=H).json()["items"] == []


def test_수집_파일을_다시_옮겨도_담은_것이_남는다(client):
    client.put("/api/programs/2/saved", headers=H, json={"saved": True})
    changed = program(2, "2000-01-01T00:00:00+09:00", "2099-06-01T00:00:00+09:00", points=30)
    changed.update(category="학습역량강화", target="재학생", hashtags=["글쓰기"])
    store.sync_programs([changed, program(9, "2000-01-01T00:00:00+09:00", "2099-01-09T00:00:00+09:00")])
    rows = {p["id"]: p for p in store.programs()}
    assert sorted(rows) == [1, 2, 3, 9]  # 파일에서 빠진 1과 3은 지우지 않는다
    assert (rows[2]["points"], rows[2]["category"], rows[2]["hashtags"]) == (30, "학습역량강화", ["글쓰기"])
    assert rows[2]["apply_end"] == "2099-06-01T00:00:00+09:00"  # 한국 시간으로 돌려준다
    saved = client.get("/api/programs?filter=saved", headers=H).json()["items"]
    assert [(i["id"], i["points"]) for i in saved] == [(2, 30)]


def test_프로그램_상세(client):
    full = program(7, "2000-01-01T00:00:00+09:00", "2099-01-07T00:00:00+09:00", points=10)
    full.update(
        category="학습역량강화",
        subcategory="특강·워크숍",
        place="상상관 608호",
        target="재학생",
        target_grade="3학년, 4학년",
        target_gender="전체 성별",
        target_department="전체 학과",
        summary="소개 글",
        cover_url="https://example.test/cover.jpg",
        poster_urls=["https://example.test/poster.png"],
    )
    store.sync_programs([full])
    client.put("/api/programs/7/saved", headers=H, json={"saved": True})
    body = client.get("/api/programs/7", headers=H).json()
    assert body["points"]["short"] == 280
    p = body["program"]
    assert (p["title"], p["place"], p["summary"], p["saved"], p["open"]) == (
        "프로그램 7",
        "상상관 608호",
        "소개 글",
        True,
        True,
    )
    assert p["target"] == "재학생" and p["target_limits"] == ["3학년, 4학년"]  # '전체'로 시작하는 것은 뺀다
    assert (p["cover_url"], p["poster_url"]) == ("https://example.test/cover.jpg", "https://example.test/poster.png")
    # 그림이 없는 프로그램과 없는 번호
    bare = client.get("/api/programs/1", headers=H).json()["program"]
    assert bare["cover_url"] is None and bare["poster_url"] is None and bare["target_limits"] == []
    assert client.get("/api/programs/999", headers=H).status_code == 404
    assert client.get("/api/programs/7").status_code == 401


def test_프로그램_요청을_검증한다(client):
    assert client.get("/api/programs").status_code == 401
    assert client.get("/api/programs?filter=nope", headers=H).status_code == 422
    assert client.put("/api/programs/999/saved", headers=H, json={"saved": True}).status_code == 404


LIST_HTML = """
<table><tbody>
<tr class="notice"><td class="td-num">공지</td><td class="td-title alignL">
  <a href="/bbs/hansung/2127/61688/artclView.do"><strong>맨 위에 고정된 오래된 글</strong></a></td>
  <td class="td-write">학생성공센터</td><td class="td-date">2022.08.29</td></tr>
<tr><td class="td-num">4980</td><td class="td-title alignL">
  <a href="/bbs/hansung/2127/226490/artclView.do" onclick="jf_viewArtcl('hansung', '2127', '226490')">
  <span class="cate-name color-16"><i>학사</i></span> <strong>2026학년도 2학기 기말고사 시행 안내</strong>
  <span class="new">새글</span></a></td>
  <td class="td-write"> 학사운영팀 </td><td class="td-date">2026.12.02</td><td class="td-counts">1</td></tr>
<tr><td class="td-num">4979</td><td class="td-title alignL">
  <a href="/bbs/hansung/2127/226352/artclView.do"><span class="cate-name"><i>한성공지</i></span>
  <strong>동계방학 도서관 운영 안내</strong></a></td>
  <td class="td-write">학술정보팀</td><td class="td-date">2026.11.27</td></tr>
</tbody></table>
"""


def test_공지_목록_화면을_읽는다():
    rows = notices.parse_list(LIST_HTML)
    assert rows == [
        {
            "id": 226490,
            "title": "2026학년도 2학기 기말고사 시행 안내",
            "category": "학사",
            "author": "학사운영팀",
            "date": "2026-12-02",
            "is_new": True,
            "url": "https://www.hansung.ac.kr/bbs/hansung/2127/226490/artclView.do",
        },
        {
            "id": 226352,
            "title": "동계방학 도서관 운영 안내",
            "category": "한성공지",
            "author": "학술정보팀",
            "date": "2026-11-27",
            "is_new": False,
            "url": "https://www.hansung.ac.kr/bbs/hansung/2127/226352/artclView.do",
        },
    ]
    assert notices.parse_list("<html><body>점검 중</body></html>") == []


def test_공지는_분류와_검색어를_학교_게시판에_넘기고_잠시_기억한다(client, monkeypatch):
    calls = []

    def fake_fetch(self, category, query):
        calls.append((category, query))
        return LIST_HTML

    monkeypatch.setattr(notices.NoticeBoard, "_fetch", fake_fetch)
    monkeypatch.setattr(notices, "board", notices.NoticeBoard())
    body = client.get("/api/notices?category=academic&q=기말", headers=H).json()
    labels = [c["label"] for c in body["categories"]]
    assert labels[:5] == ["전체", "Stay & Study in school 장학사업", "한성공지", "학사", "비교과"]
    assert labels[5:] == ["현장실습", "진로", "취업", "장학", "창업", "국제", "감염병"]
    assert len(body["items"]) == 2
    client.get("/api/notices?category=academic&q=기말", headers=H)
    assert calls == [("academic", "기말")]  # 같은 요청은 학교 서버에 다시 보내지 않는다
    assert client.get("/api/notices?category=nope", headers=H).status_code == 422
    assert client.get("/api/notices").status_code == 401


def test_학교_게시판이_안_열리면_알린다(client, monkeypatch):
    import httpx

    def broken(self, category, query):
        raise httpx.ConnectError("down")

    monkeypatch.setattr(notices.NoticeBoard, "_fetch", broken)
    monkeypatch.setattr(notices, "board", notices.NoticeBoard())
    r = client.get("/api/notices", headers=H)
    assert r.status_code == 502 and "불러오지 못했어요" in r.json()["detail"]
