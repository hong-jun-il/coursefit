"""종합정보시스템(종정시, info.hansung.ac.kr)에서 학생의 학적과 이수내역 읽기.

학생이 넣은 계정으로 종정시에 로그인해 조회 화면 네 개를 읽고 Student로 만든다.
비밀번호와 종정시 세션은 fetch가 끝나면 버린다. 저장하지 않고 로그에도 남기지 않는다.
수집 허락, 화면 구조, 가정으로 둔 것은 docs/domain-rules.md의 "종정시에서 불러오기"에 적혀 있다.

읽는 화면:
- 학적조회 > 기본사항: 이름, 학년, 제1·제2트랙, 주야, 입학일자
- 성적조회(누적): 소속 학부, 학기별 이수 과목, 교양 이수 현황
- 수강신청서: 이번 학기에 듣는 과목
- 졸업(가)사정 결과조회: 비교과 포인트

parse_*와 build_student는 받은 HTML만으로 결과가 정해진다. 테스트는 구조만 본뜬 가상 HTML로 한다.
"""

import os
import re
from dataclasses import dataclass, field
from typing import get_args
from urllib.parse import urljoin, urlsplit

import httpx
from bs4 import BeautifulSoup, Tag

from app.catalog import Catalog, norm
from app.models import MAJOR_CATEGORIES, Category, Program, Student, TakenCourse
from app.rules.graduation import GRADE_POINTS

BASE = "https://info.hansung.ac.kr"
HOST = "info.hansung.ac.kr"
LOGIN = "/servlet/s_gong.gong_login_ssl"
HOME = "/jsp_21/index.jsp"
BASIC = "/jsp_21/student/hakjuk/collage_register_hakjuk_rwd.jsp"
GRADES = "/jsp_21/student/grade/total_grade.jsp"
ENROLLED = "/jsp_21/student/kyomu/h_sugang_search_s01_h.jsp"
AUDIT = "/jsp_21/student/graduation/joluprequire_track.jsp"
# 로그인하지 않았거나 세션이 끊기면 안쪽 화면은 이 문구의 알림만 돌려준다.
LOST = "로그인 정보를 잃었습니다"
# 첫 화면(index.jsp)은 문구가 다르다. 다른 곳에서 같은 계정으로 로그인해도 이 알림이 온다.
KICKED = "로그인 정보가 잘못되거나"
ENCODING = "cp949"  # 화면은 MS949로 내려온다

CATEGORIES: tuple[str, ...] = get_args(Category)
NOT_EARNED = {"F", "NP"}
GRADED = {*GRADE_POINTS, "P", "NP"}  # 성적이 나왔다고 볼 수 있는 값
# 성적조회(누적)의 과목 줄은 옛 영역 이름을, 이수 현황 표는 새 영역 이름을 쓴다.
# 짝은 졸업(가)사정 화면의 두 표(같은 순서, 같은 값)에서 확인했다.
# 예술·체육 영역은 과목 줄에 "예술과 체육 분야"로 적힌다 (두 번째 학생의 화면에서 확인).
AREA_BY_OLD = {
    "사회봉사와심신수양": "예술과 스포츠 상상력",
    "예술과체육": "예술과 스포츠 상상력",
    "인문학": "인문학적 상상력",
    "사회과학": "사회과학적 상상력",
    "자연과학및정보기술": "과학기술 상상력",
    "융합교양": "융합적 상상력",
}


class PortalError(Exception):
    """종정시에 닿지 못했거나 화면을 읽지 못했다."""


class LoginFailed(PortalError):
    """아이디나 비밀번호가 맞지 않는다."""


class Unsupported(PortalError):
    """읽기는 했지만 우리 기준 데이터에 없는 소속이다."""


@dataclass
class Basic:
    name: str
    year: int
    track1: str | None
    track2: str | None
    night: bool
    admitted: int  # 입학 연도


@dataclass
class GradeRow:
    year: int
    term: str  # 화면에 적힌 그대로. 정규 학기는 "1", "2"
    category: str
    name: str
    code: str | None
    credits: float
    grade: str | None
    note: str  # "현재 : 제2트랙 …" 또는 "선필교(사회과학 분야)"


@dataclass
class Grades:
    unit: str  # 소속 학부(학과) 이름
    rows: list[GradeRow]
    basic_names: list[str] = field(default_factory=list)  # 필수교양(기초)으로 치는 과목 이름
    area_credits: dict[str, float] = field(default_factory=dict)  # 선택필수교양 영역별 이수 학점


@dataclass
class EnrolledRow:
    code: str | None
    name: str
    category: str
    credits: float
    track: str | None
    retake: tuple[int, int, str] | None  # 다시 듣는 과목이면 전에 들은 (연도, 학기, 과목코드)


@dataclass
class Enrolled:
    calendar_year: int
    calendar_term: int
    rows: list[EnrolledRow]


# ---------- 화면 읽기 ----------
def _text(tag: Tag) -> str:
    return " ".join(tag.get_text(" ", strip=True).split())


def _cells(row: Tag) -> list[Tag]:
    return row.find_all(["td", "th"], recursive=False)


def parse_basic(html: str) -> Basic:
    """학적조회 > 기본사항. 이름표(th) 바로 옆 칸(td)이 값이다."""
    soup = BeautifulSoup(html, "html.parser")
    pairs: dict[str, str] = {}
    for th in soup.find_all("th"):
        td = th.find_next_sibling()
        if isinstance(td, Tag) and td.name == "td":
            pairs.setdefault(re.sub(r"\s", "", th.get_text()), _text(td))  # 보호자 표의 '성명'보다 앞의 것을 쓴다
    try:
        first = pairs["전공명(제1트랙)"]
        return Basic(
            name=pairs["성명"],
            year=int(pairs["학년"]),
            track1=re.sub(r"\s*\((주간|야간)\)\s*$", "", first) or None,
            track2=pairs.get("제2트랙") or None,
            night="(야간)" in first,
            admitted=int(pairs["입학일자"][:4]),
        )
    except (KeyError, ValueError) as error:
        raise PortalError("학적조회 화면을 읽지 못했어요") from error


def parse_grades(html: str) -> Grades:
    """성적조회(누적). 학기마다 카드 하나에 과목 표가 있고, 위쪽에 교양 이수 현황 표가 있다."""
    soup = BeautifulSoup(html, "html.parser")
    heading = soup.select_one("ul.list_1 strong.objHeading_h3")
    unit = re.search(r"\(\w+\)\s*(.+?)\s+\d\s*학년", _text(heading)) if heading else None
    if unit is None:
        raise PortalError("성적조회 화면을 읽지 못했어요")
    out = Grades(unit=unit.group(1), rows=[])
    for table in soup.find_all("table"):
        rows = table.find_all("tr")
        head = _text(rows[0]) if rows else ""
        if "교과코드" in head:
            out.rows += _term_rows(table)
            continue
        texts = [[_text(c) for c in _cells(r)] for r in rows]
        flat = [t for row in texts for t in row]
        if "필수교양(기초)" in flat:
            for row in texts[2:]:
                for name in row[0::2]:
                    if name and not name.replace(" ", "").startswith("소계"):
                        # "…첫 걸음or AI와 SW기초"처럼 or가 앞말에 붙어 있다
                        out.basic_names += [n.strip() for n in re.split(r"(?<![A-Za-z])or\s+", name) if n.strip()]
        elif "선택필수교양" in flat:
            for row in texts:
                for label, value in zip(row[0::2], row[1::2], strict=False):
                    area = re.search(r"과목\s*\((.+?)\)$", label)
                    if area and re.fullmatch(r"[\d.]+", value):
                        out.area_credits[area.group(1)] = float(value)
    return out


def _term_rows(table: Tag) -> list[GradeRow]:
    card = table.find_parent("div", class_="card")
    title = card.select_one(".card-header .objHeading_h3") if card else None
    term = re.search(r"(\d{4})\s*학년도\s*(\S+)\s*학기", _text(title)) if title else None
    if term is None:
        raise PortalError("성적조회 화면의 학기 표기를 읽지 못했어요")
    out = []
    for tr in table.find_all("tr"):
        tds = tr.find_all("td", recursive=False)
        if len(tds) < 6:
            continue
        out.append(
            GradeRow(
                year=int(term.group(1)),
                term=term.group(2),
                category=_text(tds[0]),
                name=re.sub(r"^\(R\)\s*", "", _text(tds[1])),
                code=_text(tds[2]) or None,
                credits=float(_text(tds[3])),
                grade=_text(tds[4]) or None,
                note=_text(tds[5]),
            )
        )
    return out


def parse_enrolled(html: str) -> Enrolled | None:
    """수강신청서. 이번 학기에 신청한 과목이다. 학기 표기를 못 찾으면 None."""
    soup = BeautifulSoup(html, "html.parser")
    term = re.search(r"(\d{4})\s*학년도\s*(\d)\s*학기", soup.get_text(" "))
    if term is None:
        return None
    out = Enrolled(calendar_year=int(term.group(1)), calendar_term=int(term.group(2)), rows=[])
    for table in soup.find_all("table"):
        first = table.find("tr")
        head = _text(first) if first else ""
        if "과목코드" not in head or "재수강내역1" not in head:
            continue
        for tr in table.find_all("tr"):
            tds = [_text(td) for td in tr.find_all("td", recursive=False)]
            if len(tds) < 16 or "폐강" in "".join(tds[16:]):
                continue
            again = (int(tds[7]), int(tds[8]), tds[9]) if tds[7].isdigit() and tds[8].isdigit() and tds[9] else None
            out.rows.append(
                EnrolledRow(
                    code=tds[1] or None,
                    name=tds[2],
                    category=tds[3],
                    credits=float(tds[5]),
                    track=tds[15] or None,
                    retake=again,
                )
            )
    return out


def parse_points(html: str) -> int | None:
    """졸업(가)사정 결과조회의 비교과 포인트."""
    cell = BeautifulSoup(html, "html.parser").find("td", attrs={"data-th": "비교과포인트"})
    value = _text(cell) if isinstance(cell, Tag) else ""
    return int(value) if value.isdigit() else None


# ---------- Student로 옮기기 ----------
def _term_no(label: str) -> tuple[int, bool]:
    """학기 표기를 (1 또는 2, 정규 학기인가)로. 계절학기는 앞선 정규 학기에 붙인다."""
    if label in ("1", "2"):
        return int(label), True
    if "여름" in label or "하계" in label:
        return 1, False
    if "겨울" in label or "동계" in label:
        return 2, False
    raise PortalError("성적조회 화면의 학기 표기를 읽지 못했어요")


def _is_basic(name: str, basic_names: list[str]) -> bool:
    key = norm(name)
    return any(key.startswith(norm(b)) for b in basic_names)


def _area(note: str) -> str | None:
    """과목 줄의 '선필교(사회과학 분야)'에서 영역 이름을."""
    hit = re.search(r"선필교\((.+?)\)", note)
    if hit is None:
        return None
    old = norm(hit.group(1)).removesuffix("분야")
    return AREA_BY_OLD.get(old, hit.group(1).strip())


def _category(value: str) -> Category:
    """우리 판정이 아는 이수구분만 그대로 둔다. 나머지(부전공, 교직 등)는 자유선택으로 센다."""
    return value if value in CATEGORIES else "일선"  # type: ignore[return-value]


def _split(rows: list[GradeRow], enrolled: Enrolled | None) -> tuple[list[GradeRow], list[EnrolledRow]]:
    """성적이 나온 과목과 아직 듣고 있는 과목으로 나눈다.

    성적이 공개된 과목은 누적 성적에 올라온 뒤에도 수강신청서에 남아 있을 수 있다. 둘 다 세면 학점이 두 배가 된다.
    누적 성적에 줄만 있고 성적이 아직 없는 과목은 듣고 있는 것으로 본다.
    """
    if enrolled is None:
        return rows, []
    now = (enrolled.calendar_year, enrolled.calendar_term)

    def same(row: GradeRow, item: EnrolledRow) -> bool:
        if (row.year, _term_no(row.term)[0]) != now:
            return False
        return row.code == item.code if row.code and item.code else norm(row.name) == norm(item.name)

    studying = [i for i in enrolled.rows if not any(r.grade in GRADED and same(r, i) for r in rows)]
    return [r for r in rows if not any(same(r, i) for i in studying)], studying


def build_student(
    student_no: str,
    basic: Basic,
    grades: Grades,
    enrolled: Enrolled | None,
    points: int | None,
    catalog: Catalog,
) -> Student:
    units = {norm(u["name"]): uid for uid, u in catalog.units.items()}
    admissions = {norm(a["name"]): aid for aid, a in catalog.admission_units.items()}
    admission = admissions.get(norm(grades.unit))
    if admission is None:
        raise Unsupported("기준 데이터에 없는 소속이에요")
    track1 = units.get(norm(basic.track1)) if basic.track1 else None
    track2 = units.get(norm(basic.track2)) if basic.track2 else None

    rows, now = _split(grades.rows, enrolled)
    left = dict(grades.area_credits)  # 학교가 센 영역별 학점에서 영역을 아는 과목을 뺀 나머지
    regular: set[tuple[int, int]] = set()
    failed: dict[str, float] = {}
    f_credits: dict[str, float] = {}
    courses: list[TakenCourse] = []
    unknown: list[TakenCourse] = []  # 영역이 화면에 적혀 있지 않은 교양
    for row in rows:
        term, is_regular = _term_no(row.term)
        if is_regular:
            regular.add((row.year, term))
        if row.grade in NOT_EARNED:
            # 학점을 받지 못했다. 이수 과목에는 넣지 않고, 그 학기에 신청했다는 것만 남긴다.
            key = f"{row.year}-{term}"
            failed[key] = failed.get(key, 0) + row.credits
            if row.grade == "F":
                f_credits[key] = f_credits.get(key, 0) + row.credits
            continue
        category = _category(row.category)
        slot = re.search(r"현재\s*:\s*제([12])트랙", row.note)
        area = _area(row.note)
        group = None
        if category == "일교":
            group = "free"
        elif category == "선필교" or (category == "교필" and area):
            group = "selective"
        elif category == "교필":
            group = "basic"
        course = TakenCourse(
            code=row.code,
            name=row.name,
            credits=row.credits,
            grade=row.grade,
            category=category,
            slot=int(slot.group(1)) if slot and category in MAJOR_CATEGORIES else None,
            liberal_group=group,  # type: ignore[arg-type]
            liberal_area=area if group == "selective" else None,
            taken_year=row.year,
            taken_term=term,
        )
        courses.append(course)
        if group == "selective" and area:
            left[area] = left.get(area, 0) - row.credits
        elif group == "selective" or (category == "교필" and not _is_basic(row.name, grades.basic_names)):
            unknown.append(course)
    # 필수교양 목록에 없는 교필과 영역이 안 적힌 선필교는 학교가 센 영역별 학점의 남는 자리에 넣는다.
    for course in unknown:
        fit = next((a for a, credits in left.items() if credits >= course.credits), None)
        if fit:
            course.liberal_group, course.liberal_area = "selective", fit
            left[fit] -= course.credits

    slots = {norm(n): s for s, n in ((1, basic.track1), (2, basic.track2)) if n}
    earned = {(c.taken_year, c.taken_term, c.code) for c in courses}
    for item in now:
        # 이미 학점을 받은 과목을 다시 듣는 것이면 새로 느는 학점이 없다.
        # 전에 받은 성적은 새 성적이 나올 때까지 평점에 그대로 들어가므로 그 기록은 남겨 둔다.
        again = item.retake is not None and item.retake in earned
        category = _category(item.category)
        group = {"일교": "free", "선필교": "selective"}.get(category)
        if category == "교필":
            group = "basic" if _is_basic(item.name, grades.basic_names) else "selective"
        courses.append(
            TakenCourse(
                code=item.code,
                name=item.name,
                credits=0.0 if again else item.credits,
                category=category,
                slot=slots.get(norm(item.track)) if item.track and category in MAJOR_CATEGORIES else None,
                liberal_group=group,  # type: ignore[arg-type]
                taken_year=enrolled.calendar_year if enrolled else 0,
                taken_term=enrolled.calendar_term if enrolled else 0,
                state="in_progress",
                retake=again,
            )
        )

    year, term, calendar = _position(basic, regular, enrolled if now else None, enrolled)
    return Student(
        id=student_no,
        name=basic.name,
        cohort=basic.admitted,
        admission_unit_id=admission,
        day_night="야간" if basic.night else "주간",
        year=year,
        term=term,
        calendar_year=calendar[0],
        calendar_term=calendar[1],
        program=Program(track1=track1, track2=track2, status="confirmed" if track1 else "none"),
        points=points or 0,
        courses=courses,
        failed_credits=failed,
        f_credits=f_credits,
    )


def _position(
    basic: Basic, regular: set[tuple[int, int]], studying: Enrolled | None, enrolled: Enrolled | None
) -> tuple[int, int, tuple[int, int]]:
    """지금 다니는(또는 곧 시작할) 학년·학기와 달력 학기.

    학년은 학적조회의 값을 쓰고, 학기는 다닌 정규 학기 수로 센다. 8학기를 넘기면 5학년(초과학기)으로 본다.
    2학기를 마쳤는데 학적조회의 학년이 아직 오르지 않았으면 다음 학년으로 본다. 그대로 두면 마친 학년으로 되돌아간다.
    """
    if studying:
        calendar = (studying.calendar_year, studying.calendar_term)
    else:
        last = max(regular, default=None)
        upcoming = (basic.admitted, 1) if last is None else ((last[0], 2) if last[1] == 1 else (last[0] + 1, 1))
        listed = (enrolled.calendar_year, enrolled.calendar_term) if enrolled else upcoming
        calendar = max(upcoming, listed)  # 휴학했다면 수강신청서의 학기가 더 뒤다
    index = len(regular - {calendar})  # 지금 학기 앞에 마친 정규 학기 수
    counted_year = index // 2 + 1
    extra = basic.year >= 4 and counted_year > 4
    moving_up = index % 2 == 0 and counted_year == basic.year + 1
    year = counted_year if extra or moving_up else basic.year
    return year, index % 2 + 1, calendar


# ---------- 종정시에 다녀오기 ----------
def _lost(text: str) -> bool:
    return LOST in text or KICKED in text


def _page(client: httpx.Client, path: str, trace: list[str] | None = None, cut_ok: bool = False) -> str:
    """화면 하나를 읽는다. cut_ok면 응답이 중간에 끊겨도 받은 데까지 쓴다."""
    body, cut = b"", False
    with client.stream("GET", path) as response:
        try:
            for chunk in response.iter_bytes():
                body += chunk
        except httpx.RemoteProtocolError:
            if not cut_ok or not body:
                raise
            cut = True
    text = body.decode(ENCODING, errors="replace")
    if trace is not None:  # 화면 내용은 남기지 않는다. 크기와, 로그인이 풀렸는지만 남긴다.
        marks = (" (로그인 풀림)" if _lost(text) else "") + (" (중간에 끊김)" if cut else "")
        trace.append(f"GET {path} → {response.status_code} {len(body)}바이트{marks}")
    if response.status_code != 200:
        raise PortalError("종정시가 화면을 주지 않았어요")
    return text


def _login(client: httpx.Client, student_no: str, password: str, trace: list[str] | None) -> None:
    def note(method: str, response: httpx.Response) -> None:
        if trace is not None:  # 주소의 경로와 상태만 남긴다. 값은 남기지 않는다.
            location = urlsplit(response.headers.get("location", "")).path
            trace.append(f"{method} {response.url.path} → {response.status_code} {location}".rstrip())

    note("GET", client.get("/"))
    form = {"id": student_no, "passwd": password, "changePass": "", "return_url": "null"}
    response = client.post(LOGIN, data=form, headers={"Referer": f"{BASE}/"})
    note("POST", response)
    for hop in range(5):
        if not response.is_redirect:
            break
        target = urlsplit(urljoin(str(response.url), response.headers["location"]))
        if hop == 0 and target.path in ("", "/", "/index.jsp"):
            raise LoginFailed("아이디 또는 비밀번호가 맞지 않아요")  # 실패하면 첫 화면으로 돌려보낸다
        if target.hostname != HOST:
            break
        # 종정시는 로그인 뒤 다음 주소를 http://로 알려 준다 (http로 가도 https로 다시 보낸다).
        # 로그인 쿠키가 암호화 없이 나가지 않게 처음부터 https로 간다. 운영 서버는 밖으로 443번만 연다.
        if target.scheme == "http":
            target = target._replace(scheme="https")
        response = client.get(target.geturl())
        note("GET", response)


def _read(
    student_no: str,
    password: str,
    paths: tuple[str, ...],
    *,
    optional: tuple[str, ...] = (),
    client: httpx.Client | None = None,
    trace: list[str] | None = None,
) -> dict[str, str]:
    """로그인한 뒤 화면들을 차례로 읽는다. optional의 화면은 읽지 못하면 빈 문자열로 둔다."""
    contact = os.environ.get("CRAWL_CONTACT") or "student project"
    own = client is None
    client = client or httpx.Client(base_url=BASE, timeout=15.0, headers={"User-Agent": f"CourseFit/0.1 ({contact})"})
    pages: dict[str, str] = {}
    try:
        _login(client, student_no, password, trace)
        for path in paths:
            try:
                pages[path] = _page(client, path, trace, cut_ok=path in optional)
            except (httpx.HTTPError, PortalError) as error:
                if trace is not None:
                    trace.append(f"{type(error).__name__} {path}")
                if path not in optional:
                    raise
                pages[path] = ""
    except httpx.HTTPError as error:
        raise PortalError("종정시에 연결하지 못했어요") from error
    finally:
        if own:
            client.close()
    if _lost(pages[paths[0]]):  # 로그인 요청은 받아 줬지만 첫 화면부터 풀려 있다
        raise LoginFailed("아이디 또는 비밀번호가 맞지 않아요")
    if any(_lost(page) for page in pages.values()):
        raise PortalError("종정시 로그인이 중간에 끊겼어요")
    return pages


def authenticate(
    student_no: str,
    password: str,
    *,
    client: httpx.Client | None = None,
    trace: list[str] | None = None,
) -> None:
    """계정이 맞는지만 확인한다. 학적이나 성적 화면은 열지 않는다. 틀리면 LoginFailed."""
    _read(student_no, password, (HOME,), client=client, trace=trace)


def fetch_grades(
    student_no: str,
    password: str,
    *,
    client: httpx.Client | None = None,
    trace: list[str] | None = None,
) -> Grades:
    """종정시에 로그인해 성적조회(누적) 화면 하나만 읽는다. 로그인까지 요청은 다섯 번이다.

    이 화면에 소속 학부, 학기별 과목·학점·성적·귀속 트랙, 교양 이수 현황이 모두 있다.
    """
    pages = _read(student_no, password, (GRADES,), client=client, trace=trace)
    return parse_grades(pages[GRADES])


def fetch(
    student_no: str,
    password: str,
    catalog: Catalog,
    *,
    client: httpx.Client | None = None,
    trace: list[str] | None = None,
) -> Student:
    """종정시에 로그인해 화면 네 개를 읽고 학생 한 명으로 만든다. 졸업(가)사정은 읽지 못해도 넘어간다."""
    pages = _read(student_no, password, (BASIC, GRADES, ENROLLED, AUDIT), optional=(AUDIT,), client=client, trace=trace)
    return build_student(
        student_no,
        parse_basic(pages[BASIC]),
        parse_grades(pages[GRADES]),
        parse_enrolled(pages[ENROLLED]),
        parse_points(pages[AUDIT]),
        catalog,
    )
