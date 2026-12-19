"""시간표: 내 시간표, 강의 찾기, 담기, 로드맵에서 불러오기. 강의와 교수는 모두 가상이다."""

import pytest
from fastapi.testclient import TestClient

from app.catalog import get_catalog
from app.lectures import build
from app.main import app
from app.rules import timetable as rules
from app.store import store
from tests.test_api import finish_confirmed
from tests.test_lectures import course, term

JUNIOR = "2471002"  # 24학번 모바일소프트웨어 × 빅데이터, 주간, 2026년 2학기에 3학년 2학기
MOBILE, BIG, LIBERAL = ("V021", "모바일소프트웨어트랙"), ("V022", "빅데이터트랙"), ("L330", "교양필수")


@pytest.fixture
def client():
    store.reset()
    return TestClient(app)


def open_lectures(semester="2026-2"):
    """그 학기에 가상 강의를 연다: 겹치는 분반, 야간 분반, 다른 트랙에서 구분이 다른 분반."""
    mobile = [
        course("M1", "A", kwamokname="가상 모바일", isugubun="전필", classroom="공학관101  월1~2"),
        course("M1", "B", kwamokname="가상 모바일", isugubun="전필", classroom="공학관101  화1~2"),
        course("M1", "N", kwamokname="가상 모바일", isugubun="전필", juya="야", classroom="공학관101  월10~11"),
        course("M2", "A", kwamokname="가상 설계", classroom="공학관102  월1M~3", haknean="4"),
        course("S1", "A", kwamokname="가상 공통", isugubun="전선", classroom="공학관103  수1~2"),
    ]
    big = [course("S1", "A", kwamokname="가상 공통", isugubun="전필", classroom="공학관103  수1~2")]
    liberal = [
        course(
            "G1",
            "A",
            kwamokname="AI와 글쓰기",
            isugubun="교필",
            haknean="전학년",
            classroom="",
            kwamok_gubun="온라인100%",
        )
    ]
    store.sync_lectures(
        build(term((*MOBILE, mobile), (*BIG, big), (*LIBERAL, liberal), semester=semester), get_catalog())
    )


def find(client, h, **params):
    r = client.get("/api/timetable/lectures", headers=h, params=params)
    assert r.status_code == 200, r.text
    return r.json()


def section(view, code, letter):
    course_ = next(c for c in view["courses"] if c["code"] == code)
    return next(s for s in course_["sections"] if s["section"] == letter)


# ---------- 규칙 ----------
def test_시간이_한_번이라도_겹치는지_본다():
    a = [{"day": 0, "start": 540, "end": 660}]
    assert rules.overlaps(a, [{"day": 0, "start": 600, "end": 700}])
    assert not rules.overlaps(a, [{"day": 0, "start": 660, "end": 700}])  # 끝나자마자 시작하면 겹치지 않는다
    assert not rules.overlaps(a, [{"day": 1, "start": 540, "end": 660}])
    assert not rules.overlaps(a, [])  # 시간이 없는 강의는 어느 것과도 겹치지 않는다


def test_내_과정과_주야가_다른_분반을_알아본다():
    assert rules.crossed({"day_night": "야"}, "주간") == "야간"
    assert rules.crossed({"day_night": "주"}, "야간") == "주간"
    assert rules.crossed({"day_night": "주"}, "주간") is None and rules.crossed({"day_night": "야"}, "야간") is None
    assert rules.crossed({"day_night": "합"}, "주간") is None and rules.crossed({"day_night": "합"}, "야간") is None
    assert rules.night_locked({"day_night": "주"}, "야간") and not rules.night_locked({"day_night": "합"}, "주간")


def test_조사와_학기_이름():
    assert (rules.with_gwa("자료구조"), rules.with_gwa("알고리즘"), rules.with_gwa("Java")) == (
        "자료구조와",
        "알고리즘과",
        "Java와",
    )
    assert rules.term_label("2026-2") == "2026년 2학기"


# ---------- 화면 ----------
def test_강의가_없으면_빈_시간표다(client):
    h = finish_confirmed(client, JUNIOR)
    view = client.get("/api/timetable", headers=h).json()
    assert (view["term"], view["label"], view["sections"], view["terms"]) == ("2026-2", "2026년 2학기", [], [])
    assert client.get("/api/timetable").status_code == 401


def test_지금_학기의_강의가_없으면_가장_최근_학기를_보여준다(client):
    h = finish_confirmed(client, JUNIOR)
    open_lectures("2026-1")
    assert client.get("/api/timetable", headers=h).json()["term"] == "2026-1"
    open_lectures("2026-2")
    view = client.get("/api/timetable", headers=h).json()
    assert view["term"] == "2026-2" and [t["term"] for t in view["terms"]] == ["2026-2", "2026-1"]
    assert client.get("/api/timetable?term=2025-1", headers=h).status_code == 404


def test_강의를_과목으로_묶어_찾는다(client):
    h = finish_confirmed(client, JUNIOR)
    open_lectures()
    view = find(client, h)
    assert [c["name"] for c in view["courses"]] == ["가상 공통", "가상 모바일", "가상 설계", "AI와 글쓰기"]  # 한글 먼저
    assert view["total"] == 4 and view["next"] is None
    mobile = view["courses"][1]
    assert (mobile["category"], mobile["grade"], mobile["credits"]) == ("전필", 3, 3)
    assert [(s["section"], s["cross"], s["picked"]) for s in mobile["sections"]] == [
        ("A", None, 0),
        ("B", None, 0),
        ("N", "야간", 0),  # 주간 학생에게 야간 분반은 표시만 한다
    ]
    # 1트랙의 값을 보여준다. 빅데이터트랙으로 거르면 그 트랙의 이수구분으로 보인다
    assert view["courses"][0]["category"] == "전선"
    only = find(client, h, track="eng-4896")
    assert [(c["name"], c["category"]) for c in only["courses"]] == [("가상 공통", "전필")]
    # 필터: 학년(전학년은 늘 나온다), 구분, 교양 묶음, 검색
    assert [c["code"] for c in find(client, h, grades=[4])["courses"]] == ["M2", "G1"]
    assert [c["code"] for c in find(client, h, groups=["전공필수"])["courses"]] == ["M1"]
    assert [c["code"] for c in find(client, h, track="교양필수")["courses"]] == ["G1"]
    assert [c["code"] for c in find(client, h, q="글 쓰기")["courses"]] == ["G1"]
    assert [c["code"] for c in find(client, h, q="m2")["courses"]] == ["M2"]
    tracks = view["filters"]["tracks"]
    assert [(t["name"], t["tag"]) for t in tracks[:3]] == [
        ("로드맵에 담은 과목", None),
        ("모바일소프트웨어트랙", "1트랙"),
        ("빅데이터트랙", "2트랙"),
    ]
    # 그 뒤에는 그 학기에 강의가 열린 것만 나온다
    assert [(t["name"], t["group"]) for t in tracks[3:]] == [("교양필수", "교양")]


def test_트랙_필터는_수집한_모든_트랙을_준다(client):
    """내 소속의 트랙만이 아니라, 그 학기 강의시간표에 나온 트랙과 전공을 모두 고를 수 있다."""
    h = finish_confirmed(client, JUNIOR)
    mobile = [course("M1", "A", kwamokname="가상 모바일", isugubun="전필", classroom="공학관101  월1~2")]
    fashion = [course("F1", "A", kwamokname="가상 패션", isugubun="전선", classroom="탐구관101  화1~2")]
    old = [course("O1", "A", kwamokname="가상 옛과목", isugubun="전선", classroom="탐구관102  수1~2")]
    liberal = [course("G1", "A", kwamokname="AI와 글쓰기", isugubun="교필", haknean="전학년", classroom="")]
    store.sync_lectures(
        build(
            term(
                (*MOBILE, mobile),
                ("F100", "패션마케팅트랙", fashion),
                ("O100", "가상옛학과", old),
                (*LIBERAL, liberal),
                semester="2026-2",
            ),
            get_catalog(),
        )
    )
    tracks = find(client, h)["filters"]["tracks"]
    names = [t["name"] for t in tracks]
    # 내 트랙, 교양, 단과대로 묶인 다른 학부의 트랙, 편성표에 없는 전공 순이다
    assert names[:3] == ["로드맵에 담은 과목", "모바일소프트웨어트랙", "빅데이터트랙"]
    assert names[3:] == ["교양필수", "패션마케팅트랙", "가상옛학과"]
    fashion_track = tracks[4]
    assert fashion_track["group"] == get_catalog().units[fashion_track["id"]]["college"]
    assert tracks[5]["group"] == rules.OTHER_MAJORS
    # 다른 학부의 트랙과 편성표에 없는 전공으로도 걸러진다
    assert [c["code"] for c in find(client, h, track=fashion_track["id"])["courses"]] == ["F1"]
    assert [c["code"] for c in find(client, h, track="가상옛학과")["courses"]] == ["O1"]


def test_분반을_담고_바꾸고_뺀다(client):
    h = finish_confirmed(client, JUNIOR)
    open_lectures()
    view = find(client, h)
    a, b, n = (section(view, "M1", x)["id"] for x in "ABN")

    def add(lecture_id):
        return client.post("/api/timetable/sections", headers=h, json={"term": "2026-2", "lecture_id": lecture_id})

    mine = add(a).json()
    assert [(s["name"], s["section"]) for s in mine["sections"]] == [("가상 모바일", "A")] and mine["credits"] == 3
    # 주간 학생도 야간 분반을 담을 수 있다 (화면이 담기 전에 한 번 묻는다). 담은 사람 수가 분반마다 나온다
    assert [s["section"] for s in add(n).json()["sections"]] == ["N"]
    counts = {
        s["section"]: s["picked"] for s in next(c for c in find(client, h)["courses"] if c["code"] == "M1")["sections"]
    }
    assert counts == {"A": 0, "B": 0, "N": 1}
    add(a)
    # 월요일 1~2교시와 겹치는 과목은 과목 줄에서부터 알린다
    after = find(client, h)
    design = next(c for c in after["courses"] if c["code"] == "M2")
    assert design["clash"] == {"name": "가상 모바일", "day": 0}
    r = add(design["sections"][0]["id"])
    assert r.status_code == 409 and r.json()["detail"] == "가상 모바일과 겹쳐요."
    assert next(c for c in after["courses"] if c["code"] == "M1")["taken"] == "A"
    # 같은 과목의 다른 분반을 담으면 바뀐다
    assert [s["section"] for s in add(b).json()["sections"]] == ["B"]
    assert add(design["sections"][0]["id"]).status_code == 200
    # 시간이 없는 온라인 강의는 겹치지 않는다
    online = section(after, "G1", "A")
    assert [s["name"] for s in add(online["id"]).json()["sections"]] == ["AI와 글쓰기", "가상 모바일", "가상 설계"]
    gone = client.post("/api/timetable/sections/remove", headers=h, json={"term": "2026-2", "lecture_id": b}).json()
    assert [s["code"] for s in gone["sections"]] == ["G1", "M2"]
    assert add(999999).status_code == 404


def test_로드맵의_이번_학기_과목을_불러온다(client):
    h = finish_confirmed(client, JUNIOR)
    roadmap = client.get("/api/roadmap", headers=h).json()
    now = next(t for y in roadmap["years"] for t in y["terms"] if (t["year"], t["term"]) == (3, 2))
    first, second, third = [it for it in now["items"] if it.get("code")][:3]
    rows = [
        course(first["code"], "A", kwamokname=first["name"], classroom="공학관101  월1~2"),
        course(second["code"], "A", kwamokname=second["name"], classroom="공학관101  월1~2"),  # 앞 과목과 겹친다
        course(second["code"], "B", kwamokname=second["name"], classroom="공학관101  화1~2"),
        course(third["code"], "N", kwamokname=third["name"], juya="야", classroom="공학관101  수10~11"),  # 야간뿐이다
    ]
    store.sync_lectures(build(term((*MOBILE, rows)), get_catalog()))
    assert {c["code"] for c in find(client, h, track="roadmap")["courses"]} == {
        first["code"],
        second["code"],
        third["code"],
    }
    result = client.post("/api/timetable/import", headers=h, json={"term": "2026-2"}).json()
    assert [(s["code"], s["section"]) for s in result["sections"]] == sorted(
        [(first["code"], "A"), (second["code"], "B")],
        key=lambda x: next(s["name"] for s in result["sections"] if s["code"] == x[0]),
    )
    assert result["added"] == 2 and third["name"] in result["missed"]
    again = client.post("/api/timetable/import", headers=h, json={"term": "2026-2"}).json()
    assert again["added"] == 0 and len(again["sections"]) == 2
