"""강의시간표를 읽어 DB에 넣기. 네트워크는 쓰지 않는다. 강의와 교수는 모두 가상이다."""

from urllib.parse import parse_qs

import httpx
import pytest
from sqlalchemy import select

from app import db
from app.catalog import get_catalog
from app.lectures import LecturesRejected, build, parse_classroom, period
from app.lectures_crawl import CrawlBlocked, CrawlFailed, Fetcher, crawl
from app.store import store


@pytest.fixture(autouse=True)
def fresh_db():
    store.reset()


def course(code, section="A", **values):
    base = {
        "kwamokcode": code,
        "kwamokname": f"과목 {code}",
        "isugubun": "전선",
        "hakjum": "3",
        "juya": "주",
        "bunban": section,
        "haknean": "3",
        "haknean_limit": "",
        "prof": "김가상",
        "classroom": "공학관101  월1~2M",
        "plan": f"20262{code}{section}",
        "bigo": "",
        "kwamok_gubun": "대면수업",
    }
    return {**base, **values}


def term(*majors, semester="2026-2"):
    return {"semester": semester, "majors": [{"code": c, "name": n, "courses": rows} for c, n, rows in majors]}


def many(count, **values):
    return [course(f"T{i:03}", **values) for i in range(count)]


def save(data):
    return store.sync_lectures(build(data, get_catalog()))


def saved(code):
    with store.engine.connect() as conn:
        row = conn.execute(select(db.lecture).where(db.lecture.c.code == code)).mappings().one()
        units = conn.execute(select(db.lecture_unit).where(db.lecture_unit.c.lecture_id == row["id"])).mappings().all()
    return dict(row), {u["major_name"]: dict(u) for u in units}


def test_교시를_시각으로_바꾼다():
    assert period("1") == (540, 570) and period("1M") == (570, 600)
    assert period("9M") == (17 * 60 + 30, 18 * 60)
    assert period("10") == (1080, 1110) and period("10M") == (1110, 1135)  # 야간은 55분, 5분 단위 반올림
    assert period("11") == (1135, 1165)
    assert period("14M")[1] == 22 * 60 + 30
    with pytest.raises(ValueError):
        period("15")


def test_강의실_칸을_시간으로_읽는다():
    online, times = parse_classroom("온라인강좌 1.5시간 / 탐구관 307  수4~5,목2M")
    assert online == 1.5
    assert times == [
        {"day": 2, "start": 720, "end": 810, "place": "탐구관 307"},
        {"day": 3, "start": 630, "end": 660, "place": "탐구관 307"},
    ]
    assert parse_classroom("사이버") == (0.0, []) and parse_classroom("") == (0.0, [])
    for wrong in ("공학관101", "공학관101 월요일", "공학관101 월5~2"):
        with pytest.raises(ValueError):
            parse_classroom(wrong)


def test_같은_분반은_한_번만_두고_트랙마다_다른_값을_남긴다():
    save(
        term(
            ("V021", "모바일소프트웨어트랙", [course("T1", isugubun="전필", haknean="4")]),
            ("V999", "없는 트랙", [course("T1", isugubun="일선", haknean="전학년", hakjum="2")]),
        )
    )
    row, units = saved("T1")
    assert row["times"] == [{"day": 0, "start": 540, "end": 660, "place": "공학관101"}]
    mobile, other = units["모바일소프트웨어트랙"], units["없는 트랙"]
    assert (mobile["unit_id"], mobile["category"], mobile["grade"], mobile["credits"]) == ("eng-4889", "전필", 4, 3)
    assert (other["unit_id"], other["category"], other["grade"], other["credits"]) == (None, "일선", 0, 2)


def test_다시_넣으면_고치고_빠진_분반은_지우지_않고_표시한다():
    rows = many(20)
    save(term(("V021", "모바일소프트웨어트랙", rows)))
    first = saved("T000")[0]["id"]
    changed = [{**rows[0], "prof": "이가상", "isugubun": "전필"}, *rows[2:]]
    assert save(term(("V021", "모바일소프트웨어트랙", changed)))["closed"] == 1
    row, units = saved("T000")
    assert (row["id"], row["professor"]) == (first, "이가상")  # 번호가 그대로여야 학생의 시간표와 이어진다
    assert units["모바일소프트웨어트랙"]["category"] == "전필"
    assert saved("T001")[0]["closed_at"] is not None and saved("T000")[0]["closed_at"] is None
    save(term(("V021", "모바일소프트웨어트랙", rows)))
    assert saved("T001")[0]["closed_at"] is None  # 다시 열렸다


def test_다른_학기의_강의는_건드리지_않는다():
    save(term(("V021", "모바일소프트웨어트랙", [course("T1")]), semester="2026-1"))
    save(term(("V021", "모바일소프트웨어트랙", [course("T2")])))
    assert saved("T1")[0]["closed_at"] is None


def test_읽지_못한_분반은_이전_값을_그대로_둔다():
    rows = many(120)
    save(term(("V021", "모바일소프트웨어트랙", rows)))
    broken = [{**rows[0], "classroom": "공학관101 월요일", "prof": "이가상"}, *rows[1:]]
    result = save(term(("V021", "모바일소프트웨어트랙", broken)))
    assert (result["problems"], result["closed"]) == (1, 0)
    row = saved("T000")[0]
    assert row["professor"] == "김가상" and row["closed_at"] is None


def test_이상한_데이터는_넣지_않고_이전_것을_남긴다():
    rows = many(100)
    save(term(("V021", "모바일소프트웨어트랙", rows)))
    wrong = {
        "강의가 없습니다": [],
        "줄었습니다": rows[:80],
        "읽지 못했습니다": [{**r, "juya": "새벽"} if i < 5 else r for i, r in enumerate(rows)],
    }
    for message, courses in wrong.items():
        with pytest.raises(LecturesRejected, match=message):
            save(term(("V021", "모바일소프트웨어트랙", [{**c, "prof": "이가상"} for c in courses])))
    assert saved("T050")[0]["professor"] == "김가상"
    with pytest.raises(LecturesRejected, match="정규 학기"):
        save(term(("V021", "모바일소프트웨어트랙", rows), semester="2026-3"))


MOBILE, WEB = ("V021", "모바일소프트웨어트랙"), ("V024", "웹공학트랙")


def test_강의가_있던_전공이_비면_넣지_않는다():
    rows, small = many(100), [course("W1"), course("W2")]
    save(term((*MOBILE, rows), (*WEB, small), ("X1", "빈 전공", [])))
    changed = [{**r, "prof": "이가상"} for r in rows]
    for majors in (
        [(*MOBILE, changed), (*WEB, [])],
        [(*MOBILE, changed)],
    ):  # 빈 목록이 오거나, 전공이 목록에서 사라지거나
        with pytest.raises(LecturesRejected, match="- 웹공학트랙: 2개 → 0개"):
            save(term(*majors))
    assert saved("T000")[0]["professor"] == "김가상" and saved("W1")[0]["closed_at"] is None
    # 원래 빈 전공은 비어 있어도, 새로 생겨도 괜찮다
    assert save(term((*MOBILE, rows), (*WEB, small), ("X1", "빈 전공", [course("X1")])))["shrunk"] == []
    # 정말 없어진 것을 사람이 확인하면 넣는다. 그다음부터는 원래 빈 전공이다
    data = build(term((*MOBILE, rows), ("X1", "빈 전공", [course("X1")])), get_catalog())
    assert store.sync_lectures(data, confirmed=True)["closed"] == 2
    assert store.sync_lectures(data)["closed"] == 0


def test_한_전공의_강의가_많이_줄면_알릴_것으로_돌려준다():
    rows, web = many(200), [course(f"W{i}") for i in range(20)]
    save(term((*MOBILE, rows), (*WEB, web)))
    assert save(term((*MOBILE, rows), (*WEB, web[:17])))["shrunk"] == []  # 세 개는 평범한 폐강일 수 있다
    assert save(term((*MOBILE, rows), (*WEB, web[:12])))["shrunk"] == ["- 웹공학트랙: 17개 → 12개 (5개 줄어듦)"]


def test_값이_있던_강의가_한꺼번에_비면_넣지_않는다():
    rows = [*many(200), course("P1", classroom=""), course("P2", classroom="사이버")]  # 원래 시간이 없는 강의도 있다
    save(term((*MOBILE, rows)))
    for blank, message in (
        ({"classroom": ""}, "시간이 있던 분반 200개 중 3개"),
        ({"prof": ""}, "교수가 있던 분반 202개 중 3개"),
    ):
        with pytest.raises(LecturesRejected, match=message):
            save(term((*MOBILE, [{**r, **blank} if i < 3 else r for i, r in enumerate(rows)])))
        assert save(term((*MOBILE, [{**r, **blank} if i < 2 else r for i, r in enumerate(rows)])))["saved"] == 202
        save(term((*MOBILE, rows)))


def test_과목명이_비면_그_분반만_이전_값으로_둔다():
    rows = many(120)
    save(term((*MOBILE, rows)))
    assert save(term((*MOBILE, [{**rows[0], "kwamokname": " "}, *rows[1:]])))["problems"] == 1
    assert saved("T000")[0]["name"] == "과목 T000"


@pytest.mark.parametrize(
    ("column", "value", "what"),
    [("professor", "", "교수"), ("times", [], "시간"), ("remark", None, "비고"), ("plan_code", None, "강의계획서")],
)
def test_학교가_준_값이_저장할_때_비면_처음_넣을_때도_되돌린다(column, value, what):
    data = build(term((*MOBILE, [course("T1", bigo="PF과목"), course("T2")])), get_catalog())
    data.rows[0][column] = value  # 변환 코드가 값을 빠뜨린 셈이다
    with pytest.raises(LecturesRejected, match=f"- T1 A분반: {what}$"):
        store.sync_lectures(data)
    assert not store.has_lectures("2026-2")


def test_학교가_비워_둔_칸은_그대로_넣는다():
    empty = {"classroom": "사이버", "prof": "", "plan": "X", "bigo": "", "haknean_limit": ""}
    assert save(term((*MOBILE, [course("T1", **empty)])))["saved"] == 1


def test_받은_줄이_저장에서_빠지면_모두_되돌린다():
    rows = many(10)
    save(term((*MOBILE, rows)))
    changed = [{**r, "prof": "이가상"} for r in rows]
    # 같은 분반이 다른 값으로 두 번 왔다. 하나만 저장되므로 개수가 안 맞는다
    with pytest.raises(LecturesRejected, match="모바일소프트웨어트랙: 받음 11 / 저장 10 / 못 읽음 0 → 1개 차이"):
        save(term((*MOBILE, [*changed, {**changed[0], "hakjum": "2"}])))
    assert saved("T000")[0]["professor"] == "김가상"
    assert save(term((*MOBILE, [*changed, changed[0]])))["saved"] == 10  # 똑같은 줄이 또 온 것은 하나로 센다


def test_상상더학기_분반과_시간이_없는_분반을_가린다():
    rows = [
        course("T1", "Z", kwamokname="가상 실습(상상더학기)"),
        course("T2", classroom="온라인강좌 3시간", kwamok_gubun="온라인100%"),
        course("T3", classroom=""),
    ]
    save(term(("V021", "모바일소프트웨어트랙", rows)))
    assert saved("T1")[0]["summer"] and not saved("T2")[0]["summer"]
    assert (saved("T2")[0]["online_hours"], saved("T2")[0]["times"]) == (3, [])
    assert (saved("T3")[0]["method"], saved("T3")[0]["times"]) == ("대면수업", [])


# ---------- 학교에서 받기 (가짜 응답) ----------
def xml(body):
    return f'\n<?xml version="1.0" encoding="euc-kr"?><rows>{body}</rows>'.encode("cp949")


def school(answer):
    """answer(form, 몇 번째 요청)가 돌려주는 응답을 주는 가짜 학교와, 받은 요청 목록."""
    asked = []

    def handle(request):
        form = {k: v[0] for k, v in parse_qs(request.content.decode()).items()}
        asked.append((dict(request.url.params), form, request.headers["user-agent"]))
        return answer(form, len(asked))

    return Fetcher("test", delay=0, transport=httpx.MockTransport(handle)), asked


MAJORS = xml(
    "<item><tcd>V021</tcd><tnm>[IT공과대학] 모바일소프트웨어트랙</tnm></item>"
    "<item><tcd>X1</tcd><tnm>빈 전공</tnm></item>"
)


def row_xml(values):
    return "<row>" + "".join(f"<{k}><![CDATA[{v}]]></{k}>" for k, v in values.items()) + "</row>"


def test_전공마다_한_번씩_받아_모은다():
    def answer(form, _):
        if "gubun" not in form:
            return httpx.Response(200, content=MAJORS)
        return httpx.Response(200, content=xml(row_xml(course("T1")) if form["sjungong"] == "V021" else ""))

    fetcher, asked = school(answer)
    data = crawl(fetcher, "2026-2")
    assert [(m["name"], len(m["courses"])) for m in data["majors"]] == [("모바일소프트웨어트랙", 1), ("빈 전공", 0)]
    assert asked[0][:2] == ({"gubun": "jungonglist"}, {"syearhakgi": "20262"})
    assert asked[1][1] == {"gubun": "history", "syearhakgi": "20262", "sjungong": "V021"}
    assert len(asked) == 3 and asked[0][2] == "CourseFit/0.1 (test)"
    save(data)
    assert saved("T1")[0]["professor"] == "김가상"


def test_응답에_칸이_없으면_멈추고_값이_빈_것은_받는다():
    def crawl_one(values):
        answers = [MAJORS, xml(row_xml(course("T1")) + row_xml(values)), xml("")]
        return crawl(school(lambda form, n: httpx.Response(200, content=answers[n - 1]))[0], "2026-2")

    assert len(crawl_one(course("T2", classroom=""))["majors"][0]["courses"]) == 2
    without = {k: v for k, v in course("T2").items() if k != "classroom"}
    with pytest.raises(CrawlFailed, match="classroom 칸이 없습니다. \\(모바일소프트웨어트랙 2줄 중 1줄"):
        crawl_one(without)
    for body in (b"<html><body>login</body></html>", xml("<item><code>V021</code></item>")):
        with pytest.raises(CrawlFailed):  # 강의가 없는 학기로 잘못 보면 안 된다
            crawl(school(lambda form, n, b=body: httpx.Response(200, content=b))[0], "2026-2")


def test_막히면_다시_시도하지_않고_멈춘다():
    for response in (httpx.Response(200, content=b"<html>Request Rejected</html>"), httpx.Response(403)):
        fetcher, asked = school(lambda form, n, r=response: httpx.Response(200, content=MAJORS) if n == 1 else r)
        with pytest.raises(CrawlBlocked):
            crawl(fetcher, "2026-2")
        assert len(asked) == 2


def test_잠깐_끊기면_다시_받고_끝내_안_되면_실패한다():
    def once(form, n):
        return httpx.Response(500) if n == 1 else httpx.Response(200, content=xml(""))

    fetcher, asked = school(once)
    assert crawl(fetcher, "2027-1")["majors"] == [] and len(asked) == 2  # 아직 안 나온 학기
    fetcher, asked = school(lambda form, n: httpx.Response(500))
    with pytest.raises(CrawlFailed):
        crawl(fetcher, "2026-2")
    assert len(asked) == 3
    fetcher, _ = school(lambda form, n: httpx.Response(200, content=b"<html>\xff</html>"))
    with pytest.raises(CrawlFailed):
        crawl(fetcher, "2026-2")
