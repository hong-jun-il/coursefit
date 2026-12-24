"""종정시 화면 읽기 검사. 네트워크를 쓰지 않고, 구조만 본뜬 가상 HTML로 확인한다."""

from pathlib import Path

import httpx
import pytest

from app import jongjeongsi as portal
from app.catalog import get_catalog
from app.rules.graduation import check
from app.rules.progress import taken_term_index

FIXTURES = Path(__file__).parent / "fixtures"
PAGES = {
    portal.BASIC: "jongjeongsi_basic.html",
    portal.GRADES: "jongjeongsi_grades.html",
    portal.ENROLLED: "jongjeongsi_enrolled.html",
    portal.AUDIT: "jongjeongsi_audit.html",
}


def page(path: str) -> str:
    return (FIXTURES / PAGES[path]).read_text()


@pytest.fixture
def student():
    return portal.build_student(
        "2100000",
        portal.parse_basic(page(portal.BASIC)),
        portal.parse_grades(page(portal.GRADES)),
        portal.parse_enrolled(page(portal.ENROLLED)),
        portal.parse_points(page(portal.AUDIT)),
        get_catalog(),
    )


def test_기본사항에서_학적을_읽는다():
    basic = portal.parse_basic(page(portal.BASIC))
    assert (basic.name, basic.year, basic.admitted) == ("김가상", 2, 2021)
    assert (basic.track1, basic.track2, basic.night) == ("웹공학트랙", "빅데이터트랙", True)


def test_누적_성적에서_과목과_교양_현황을_읽는다():
    grades = portal.parse_grades(page(portal.GRADES))
    assert grades.unit == "컴퓨터공학부"
    assert len(grades.rows) == 10
    retaken = next(r for r in grades.rows if r.code == "V020002")
    assert (retaken.year, retaken.term, retaken.name, retaken.credits, retaken.grade) == (
        2021,
        "1",
        "자료구조",
        3,
        "B0",
    )
    assert "AI와 SW기초" in grades.basic_names and "사고와 표현" in grades.basic_names
    assert grades.area_credits["인문학적 상상력"] == 2 and grades.area_credits["융합적 상상력"] == 3


def test_수강신청서에서_이번_학기_과목을_읽는다():
    enrolled = portal.parse_enrolled(page(portal.ENROLLED))
    assert enrolled is not None and (enrolled.calendar_year, enrolled.calendar_term) == (2022, 1)
    assert [r.code for r in enrolled.rows] == ["V024003", "V022009"]  # 폐강된 과목은 뺀다
    assert enrolled.rows[0].retake == (2021, 2, "V024003") and enrolled.rows[1].retake is None


def test_졸업사정에서_비교과_포인트를_읽는다():
    assert portal.parse_points(page(portal.AUDIT)) == 120
    assert portal.parse_points("<table></table>") is None


def test_학생의_소속과_학기를_정한다(student):
    assert (student.id, student.cohort, student.day_night, student.points) == ("2100000", 2021, "야간", 120)
    assert student.admission_unit_id == "au-eng-컴퓨터공학부"
    assert (student.program.track1, student.program.track2, student.program.status) == (
        "eng-4910",
        "eng-4896",
        "confirmed",
    )
    assert (student.year, student.term, student.calendar_year, student.calendar_term) == (2, 1, 2022, 1)


def test_못_받은_학점과_다시_듣는_과목은_한_번만_센다(student):
    done = {c.code: c for c in student.courses if c.state == "done"}
    assert "V020003" not in done  # F
    assert student.failed_credits == {"2021-1": 3.0}  # 못 받은 학점은 학기별로 남긴다 (성적 우수 추가 학점 판정에 쓴다)
    # 다시 듣는 과목: 전에 받은 성적과 학점은 남기고, 이번 신청분은 학점 없이 둔다
    assert (done["V024003"].grade, done["V024003"].credits) == ("C+", 3)
    now = {c.code: (c.slot, c.credits) for c in student.courses if c.state == "in_progress"}
    assert now == {"V024003": (1, 0), "V022009": (2, 3)}
    assert [c.code for c in student.courses if c.retake] == ["V024003"]


def test_F는_0점으로_평점에_들어가고_NP는_들어가지_않는다():
    from app.rules.graduation import gpa
    from app.rules.roadmap import main_view

    catalog = get_catalog()
    basic = portal.parse_basic(page(portal.BASIC))
    grades = portal.parse_grades(page(portal.GRADES))

    def read():
        return portal.build_student("2100000", basic, grades, None, None, catalog)

    failed = next(r for r in grades.rows if r.grade == "F")
    student = read()
    assert student.f_credits == {f"{failed.year}-{failed.term}": failed.credits} == {"2021-1": 3.0}
    graded = [c for c in student.courses if c.grade != "P"]
    points = {"A+": 4.5, "A0": 4.0, "B+": 3.5, "B0": 3.0, "C+": 2.5}

    def expected(rows):
        return int(sum(points[c.grade] * c.credits for c in rows) * 100 / (sum(c.credits for c in rows) + 3)) / 100

    result = check(student, catalog)
    assert result["gpa"]["value"] == expected(graded) < gpa(student.courses)
    first = main_view(student, {}, result, [], catalog)["years"][0]["terms"][0]
    assert first["gpa"] == expected([c for c in graded if (c.taken_year, c.taken_term) == (2021, 1)])

    failed.grade = "NP"
    student = read()
    assert student.failed_credits == {"2021-1": 3.0} and student.f_credits == {}
    assert check(student, catalog)["gpa"]["value"] == gpa(student.courses)


def test_다시_듣는_과목의_전_성적은_평점에_남는다(student):
    from app.rules.graduation import gpa

    graded = [c for c in student.courses if c.state == "done" and c.grade != "P"]
    assert any(c.code == "V024003" for c in graded)
    points = {"A+": 4.5, "A0": 4.0, "B+": 3.5, "B0": 3.0, "C+": 2.5}
    expected = sum(points[c.grade] * c.credits for c in graded) / sum(c.credits for c in graded)
    assert gpa(student.courses) == int(expected * 100) / 100


def test_귀속_트랙과_교양_분류를_옮긴다(student):
    by_code = {c.code: c for c in student.courses if c.state == "done"}
    assert (by_code["CTE0001"].category, by_code["CTE0001"].slot) == ("전기", 2)
    assert by_code["REQ0018"].liberal_group == "basic"
    assert (by_code["GEN0656"].liberal_group, by_code["GEN0656"].liberal_area) == ("selective", "사회과학적 상상력")
    assert by_code["GEN0724"].liberal_area == "융합적 상상력"
    assert by_code["GEN0789"].liberal_group == "free"
    assert by_code["GEN0805"].liberal_group is None
    # 영역이 적혀 있지 않은 교필은 학교가 센 영역별 학점의 남는 자리에 들어간다
    assert (by_code["CCA0005"].liberal_group, by_code["CCA0005"].liberal_area) == ("selective", "인문학적 상상력")


def test_읽어_온_학생으로_졸업요건을_판정할_수_있다(student):
    result = check(student, get_catalog())
    assert result["liberal"]["areas"]["earned"] == 3
    assert result["liberal"]["selective"]["earned"] == 7
    # F 3학점은 빠진다. 다시 듣는 과목은 전에 받은 3학점만 세고 이번 신청분은 세지 않는다.
    assert result["total"]["earned"] == 22 and result["total"]["in_progress"] == 3


def _published(grades: portal.Grades, enrolled: portal.Enrolled, count: int, grade: str | None = "A0") -> None:
    """수강신청서의 앞에서부터 count개 과목의 성적을 누적 성적에 올린다. 수강신청서에는 그대로 남는다."""
    for item in enrolled.rows[:count]:
        # 재수강하면 처음 들은 기록은 화면에서 사라지고 새 줄만 남는다
        grades.rows = [r for r in grades.rows if (r.year, int(r.term), r.code) != item.retake]
        term = (enrolled.calendar_year, str(enrolled.calendar_term))
        grades.rows.append(portal.GradeRow(*term, item.category, item.name, item.code, item.credits, grade, ""))


def _student(grades: portal.Grades, enrolled: portal.Enrolled | None, year: int = 2):
    basic = portal.parse_basic(page(portal.BASIC))
    basic.year = year
    return portal.build_student("2100000", basic, grades, enrolled, None, get_catalog())


def _credits(student) -> tuple[float, float]:
    total = check(student, get_catalog())["total"]
    return total["earned"], total["in_progress"]


def test_성적이_공개된_과목은_수강신청서에_남아_있어도_한_번만_센다():
    enrolled = portal.parse_enrolled(page(portal.ENROLLED))
    assert _credits(_student(portal.parse_grades(page(portal.GRADES)), enrolled)) == (22, 3)
    # 하나(재수강)만 공개됐다: 그 과목은 이수로 옮겨 가고, 나머지는 아직 듣고 있다
    grades = portal.parse_grades(page(portal.GRADES))
    _published(grades, enrolled, 1)
    student = _student(grades, enrolled)
    assert _credits(student) == (22, 3)
    assert [c.code for c in student.courses if c.state == "in_progress"] == ["V022009"]
    assert (student.year, student.term, student.calendar_year, student.calendar_term) == (2, 1, 2022, 1)
    # 모두 공개됐다: 이번 학기를 마쳤으니 다음 학기를 앞두고 있다
    grades = portal.parse_grades(page(portal.GRADES))
    _published(grades, enrolled, 2)
    student = _student(grades, enrolled)
    assert _credits(student) == (25, 0)
    assert (student.year, student.term, student.calendar_year, student.calendar_term) == (2, 2, 2022, 2)


def test_이번_학기에_F를_받은_과목도_듣는_중으로_남지_않는다():
    grades, enrolled = portal.parse_grades(page(portal.GRADES)), portal.parse_enrolled(page(portal.ENROLLED))
    _published(grades, enrolled, 2, "F")
    student = _student(grades, enrolled)
    assert _credits(student) == (19, 0)  # 재수강한 과목도 새 성적이 F면 전에 받은 학점이 없어진다
    assert student.failed_credits["2022-1"] == 6
    # 이수 과목이 하나도 없어도 다닌 학기다. 앞의 학기들은 제자리에 있다
    assert (student.year, student.term) == (2, 2)
    assert taken_term_index(student) == {(2021, 1): 0, (2021, 2): 1, (2022, 1): 2}


@pytest.mark.parametrize("blank", [None, "-"])
def test_줄은_있는데_성적이_아직_없으면_듣는_중으로_본다(blank):
    grades, enrolled = portal.parse_grades(page(portal.GRADES)), portal.parse_enrolled(page(portal.ENROLLED))
    enrolled.rows = enrolled.rows[1:]
    _published(grades, enrolled, 1, blank)
    student = _student(grades, enrolled)
    assert _credits(student) == (22, 3)
    assert (student.year, student.term) == (2, 1)


def test_이름이_같아도_과목코드가_다르면_다른_과목이다():
    grades, enrolled = portal.parse_grades(page(portal.GRADES)), portal.parse_enrolled(page(portal.ENROLLED))
    enrolled.rows = enrolled.rows[1:]
    _published(grades, enrolled, 1)
    grades.rows[-1].code = "V099999"
    assert _credits(_student(grades, enrolled)) == (25, 3)
    grades.rows[-1].code = None  # 코드가 없으면 이름으로 맞춘다
    assert _credits(_student(grades, enrolled)) == (25, 0)


def test_2학기를_마치면_학적조회의_학년이_그대로여도_다음_학년_1학기다():
    enrolled = portal.parse_enrolled(page(portal.ENROLLED))
    enrolled.calendar_year = 2021
    enrolled.calendar_term = 2
    grades = portal.parse_grades(page(portal.GRADES))
    grades.rows = [r for r in grades.rows if (r.year, r.term) == (2021, "1")]
    _published(grades, enrolled, 2)
    # 수강신청서가 남아 있든, 비었든, 다음 학기 것으로 바뀌었든 같다. 학적조회의 학년은 1이거나 이미 올라 2다
    nxt = portal.Enrolled(2022, 1, [portal.EnrolledRow("V099999", "가상과목", "전선", 3, None, None)])
    for sheet in (enrolled, None, portal.Enrolled(2022, 1, []), nxt):
        for year in (1, 2):
            student = _student(grades, sheet, year)
            assert (student.year, student.term, student.calendar_year, student.calendar_term) == (2, 1, 2022, 1)
            index = taken_term_index(student)
            assert (index[(2021, 1)], index[(2021, 2)]) == (0, 1)


def test_기준_데이터에_없는_소속은_알린다():
    grades = portal.parse_grades(page(portal.GRADES).replace("컴퓨터공학부", "없는학부"))
    with pytest.raises(portal.Unsupported):
        portal.build_student("2100000", portal.parse_basic(page(portal.BASIC)), grades, None, None, get_catalog())


def _client(login_to: str) -> httpx.Client:
    """종정시처럼 답하는 가짜 서버. 로그인 요청에는 login_to로 가라고 답한다."""

    def handle(request: httpx.Request) -> httpx.Response:
        path = request.url.path
        if path == portal.LOGIN:
            return httpx.Response(302, headers={"location": f"{portal.BASE}{login_to}"})
        if path in PAGES:
            return httpx.Response(200, content=page(path).encode(portal.ENCODING))
        return httpx.Response(200, content="<html></html>".encode(portal.ENCODING))

    return httpx.Client(base_url=portal.BASE, transport=httpx.MockTransport(handle))


def test_로그인해서_학생을_읽어_온다():
    trace: list[str] = []
    student = portal.fetch("2100000", "pw", get_catalog(), client=_client("/h_dae/dae_main.html"), trace=trace)
    assert student.name == "김가상" and len(student.courses) == 11
    assert not any("pw" in line for line in trace)


def test_성적_화면_하나만_읽을_수도_있다():
    trace: list[str] = []
    grades = portal.fetch_grades("2100000", "pw", client=_client("/h_dae/dae_main.html"), trace=trace)
    assert grades.unit == "컴퓨터공학부" and len(grades.rows) == 10
    assert [line for line in trace if "/jsp_21/" in line] == [
        f"GET {portal.GRADES} → 200 {len(page(portal.GRADES).encode(portal.ENCODING))}바이트"
    ]


def test_졸업사정_화면을_못_읽어도_나머지는_읽는다():
    def handle(request: httpx.Request) -> httpx.Response:
        path = request.url.path
        if path == portal.LOGIN:
            return httpx.Response(302, headers={"location": f"{portal.BASE}/h_dae/dae_main.html"})
        if path == portal.AUDIT:
            raise httpx.RemoteProtocolError("malformed", request=request)
        return httpx.Response(200, content=page(path).encode(portal.ENCODING) if path in PAGES else b"")

    client = httpx.Client(base_url=portal.BASE, transport=httpx.MockTransport(handle))
    student = portal.fetch("2100000", "pw", get_catalog(), client=client)
    assert student.points == 0 and len(student.courses) == 11


def test_로그인_뒤_http로_보내도_https로만_요청한다():
    """종정시는 로그인에 성공하면 http://info.hansung.ac.kr/h_dae/dae_main.html 로 보낸다 (2026-12-13 확인).
    http(80번)로 가면 로그인 쿠키가 암호화 없이 나가고, 운영 서버의 통신 제한에도 막힌다."""
    schemes: list[str] = []

    def handle(request: httpx.Request) -> httpx.Response:
        schemes.append(request.url.scheme)
        path = request.url.path
        if path == portal.LOGIN:
            return httpx.Response(302, headers={"location": f"http://{portal.HOST}/h_dae/dae_main.html"})
        if path in PAGES:
            return httpx.Response(200, content=page(path).encode(portal.ENCODING))
        return httpx.Response(200, content="<html></html>".encode(portal.ENCODING))

    client = httpx.Client(base_url=portal.BASE, transport=httpx.MockTransport(handle))
    student = portal.fetch("2100000", "pw", get_catalog(), client=client)
    assert student.name == "김가상"
    assert schemes and set(schemes) == {"https"}


def test_첫_화면으로_돌려보내면_로그인_실패다():
    with pytest.raises(portal.LoginFailed):
        portal.fetch("2100000", "pw", get_catalog(), client=_client("/"))


@pytest.mark.parametrize("notice", [portal.LOST, portal.KICKED])
def test_로그인이_풀린_화면을_받으면_실패로_본다(notice):
    lost = f'<script>alert("{notice} 다시 로그인 하십시요.");</script>'.encode(portal.ENCODING)

    def handle(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, content=lost)

    client = httpx.Client(base_url=portal.BASE, transport=httpx.MockTransport(handle))
    with pytest.raises(portal.LoginFailed):
        portal.fetch("2100000", "pw", get_catalog(), client=client)


def test_과목_줄의_영역_이름을_이수_현황의_이름으로_바꾼다():
    areas = {
        "선필교(사회과학 분야)": "사회과학적 상상력",
        "선필교(인문학 분야)": "인문학적 상상력",
        "선필교(자연과학 및 정보기술 분야)": "과학기술 상상력",
        "선필교(융합교양 분야)": "융합적 상상력",
        "선필교(예술과 체육 분야)": "예술과 스포츠 상상력",
    }
    assert {note: portal._area(note) for note in areas} == areas
    assert portal._area("현재 : 제1트랙") is None
