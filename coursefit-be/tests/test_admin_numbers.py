"""관리자의 수강 수요, 학생 통계, 자동 작업, 엑셀 파일. 학생과 강의는 모두 가상이다."""

import zipfile
from datetime import UTC, datetime, timedelta
from io import BytesIO
from xml.etree import ElementTree

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import insert, select

from app import clean_photos, community, db, demo, people, xlsx
from app.api.admin import demand
from app.main import app
from app.photos import PhotosUnavailable
from app.rules import stats
from app.store import KST, store
from tests.admins import enter
from tests.test_api import finish_confirmed
from tests.test_timetable import open_lectures

MOBILE, BIG, WEB, DESIGN, ECONOMY = "eng-4889", "eng-4896", "eng-4910", "design-5105", "sclscn-5276"
CS = "컴퓨터공학부"


class Today(datetime):
    """테스트가 보는 오늘: 2026년 12월 21일. 바꾸려면 now를 갈아 끼운다."""

    @classmethod
    def now(cls, tz=None):
        return datetime(2026, 12, 21, 12, tzinfo=tz)


@pytest.fixture(autouse=True)
def empty(monkeypatch):
    store.reset()
    monkeypatch.setattr(demand, "datetime", Today)


def student(no: str, cohort: int, track1: str | None, track2: str | None = None, year: int = 3) -> str:
    """통계에 쓸 가상 학생. 로그인할 수는 없다."""
    with store.engine.begin() as conn:
        conn.execute(
            insert(db.student).values(
                id=no,
                cohort=cohort,
                admission_unit_id="au-eng-컴퓨터공학부",
                year=year,
                program_type="conv1",
                track1_id=track1,
                track2_id=track2,
                program_status="confirmed",
                created_at=datetime.now(UTC),
            )
        )
    return no


def activity(no: str, items: list[tuple[int, int, str, str, str | None]], kind: str = "past") -> None:
    """한 활동(past)이나, 대표 로드맵(main)에 계획한 활동을 넣는다."""
    rows = [{"year": y, "term": t, "lane": lane, "name": name, "activity": a} for y, t, lane, name, a in items]
    if kind == "past":
        data = {"items": rows}
    else:
        terms = sorted({(r["year"], r["term"]) for r in rows})
        data = {
            "plan": {
                "terms": [
                    {"year": y, "term": t, "items": [r for r in rows if (r["year"], r["term"]) == (y, t)]}
                    for y, t in terms
                ]
            }
        }
    with store.engine.begin() as conn:
        conn.execute(insert(db.roadmap).values(student_id=no, kind=kind, data=data))


# ---------- 엑셀 ----------
def test_엑셀_파일은_표마다_한_장이고_글자는_수식으로_읽히지_않는다():
    raw = xlsx.build(
        [xlsx.Sheet("과목", ["이름", "수"], [["=HYPERLINK(1)", 3], ["가<나>&", None]]), xlsx.Sheet("빈 표", ["가"], [])]
    )
    box = zipfile.ZipFile(BytesIO(raw))
    assert {"xl/workbook.xml", "xl/worksheets/sheet1.xml", "xl/worksheets/sheet2.xml", "xl/styles.xml"} <= set(
        box.namelist()
    )
    for name in box.namelist():
        if name.endswith((".xml", ".rels")):
            ElementTree.fromstring(box.read(name))  # 모두 올바른 XML이다
    sheet = box.read("xl/worksheets/sheet1.xml").decode()
    assert '<t xml:space="preserve">=HYPERLINK(1)</t>' in sheet and "<f>" not in sheet
    assert "가&lt;나&gt;&amp;" in sheet and "<v>3</v>" in sheet
    assert '<sheet name="빈 표"' in box.read("xl/workbook.xml").decode()


# ---------- 셀 학생 ----------
def test_가상_학생과_탈퇴한_자리는_세지_않고_데모를_켠_서버에서는_넣어_둔_가상_학생도_센다(monkeypatch):
    for no in ("2471002", "demo1a2b3c", "mock-01", "withdrawn"):
        student(no, 2024, BIG)
    monkeypatch.setattr(demo, "enabled", lambda: False)
    assert people.of_unit(BIG) == 1 and people.by_cohort() == {2024: 1}
    # 데모 로그인으로 들어온 학생은 언제나 뺀다. 누를 때마다 늘어나 실제 수를 가린다
    monkeypatch.setattr(demo, "enabled", lambda: True)
    assert people.of_unit(BIG) == 2 and people.by_cohort() == {2024: 2}


# ---------- 수강 수요 ----------
@pytest.mark.parametrize(
    "day,term",
    [
        ((2026, 12, 21), "2027-1"),
        ((2027, 1, 4), "2027-1"),
        ((2027, 2, 28), "2027-1"),
        ((2027, 3, 2), "2027-2"),
        ((2027, 7, 5), "2027-2"),
        ((2027, 8, 31), "2027-2"),
        ((2027, 9, 1), "2028-1"),
    ],
)
def test_곧_시작할_학기를_고를_수_있다(monkeypatch, day, term):
    monkeypatch.setattr(Today, "now", classmethod(lambda cls, tz=None: datetime(*day, 12, tzinfo=tz)))
    assert [t["term"] for t in enter().get("/api/admin/demand").json()["terms"]] == [term]


def test_과목마다_담은_학생과_분반을_세고_다음_학기의_로드맵도_센다(monkeypatch):
    monkeypatch.setattr(demo, "enabled", lambda: False)
    open_lectures()
    client = TestClient(app)
    h = finish_confirmed(client, "2471002")  # 모바일소프트웨어 × 빅데이터, 2027년 1학기에 4학년 1학기
    found = client.get("/api/timetable/lectures", headers=h, params={"term": "2026-2"}).json()["courses"]
    lecture = next(s["id"] for c in found if c["code"] == "M1" for s in c["sections"] if s["section"] == "A")
    assert (
        client.post("/api/timetable/sections", headers=h, json={"term": "2026-2", "lecture_id": lecture}).status_code
        == 200
    )

    # 가상 학생이 같은 분반을 담고 같은 로드맵을 만들어도 세지 않는다
    student("mock-01", 2024, MOBILE, BIG)
    with store.engine.begin() as conn:
        table = insert(db.timetable).values(student_id="mock-01", term="2026-2", updated_at=datetime.now(UTC))
        mine = conn.execute(table.returning(db.timetable.c.id)).scalar_one()
        conn.execute(insert(db.timetable_lecture).values(timetable_id=mine, lecture_id=lecture))
        road = conn.execute(select(db.roadmap.c.data).where(db.roadmap.c.kind == "main")).scalar_one()
        conn.execute(insert(db.roadmap).values(student_id="mock-01", kind="main", data=road))

    master = enter()
    page = master.get("/api/admin/demand", params={"division": CS}).json()
    assert (page["term"], page["division"], page["released"]) == ("2026-2", CS, True)
    assert [t["term"] for t in page["terms"]] == ["2027-1", "2026-2"]
    rows = {r["code"]: r for r in page["opened"]}
    assert set(rows) == {"M1", "M2", "S1"}  # 교양은 학부의 과목이 아니다
    m1 = rows["M1"]
    assert (m1["picked"], len(m1["sections"]), m1["per_section"], m1["category"]) == (1, 3, 0, "전필")
    assert [s["count"] for s in m1["sections"]] == [1, 0, 0] and m1["years"] == [{"year": 3, "count": 1}]
    assert rows["S1"]["category"] == "전필·전선"  # 트랙마다 구분이 다르다
    assert page["opened"][0]["code"] == "M1"

    nxt = master.get("/api/admin/demand", params={"division": CS, "term": "2027-1"}).json()
    assert nxt["released"] is False and nxt["opened"] == []
    planned = {r["name"]: r for r in nxt["not_opened"]}
    plan = client.get("/api/roadmap", headers=h).json()
    first = (
        next(t for t in plan["terms"] if (t.get("calendar_year"), t.get("calendar_term")) == (2027, 1))
        if "terms" in plan
        else None
    )
    assert planned and all(r["term"] == 1 for r in nxt["not_opened"])
    assert sum(r["planned"] for r in nxt["not_opened"]) >= 1, first
    some = next(r for r in nxt["not_opened"] if r["planned"])
    assert some["years"] == [{"year": 3, "count": 1}]

    one_track = master.get("/api/admin/demand", params={"division": CS, "unit": BIG}).json()
    assert {r["code"] for r in one_track["opened"]} == {"S1"}
    assert master.get("/api/admin/demand", params={"division": "없는학부"}).status_code == 404
    assert master.get("/api/admin/demand", params={"division": CS, "unit": DESIGN}).status_code == 404
    assert master.get("/api/admin/demand", params={"term": "2019-1"}).status_code == 404

    file = master.get("/api/admin/demand.xlsx", params={"division": CS})
    assert file.headers["content-type"] == xlsx.MIME
    assert "attachment" in file.headers["content-disposition"]
    names = ElementTree.fromstring(zipfile.ZipFile(BytesIO(file.content)).read("xl/workbook.xml"))
    assert [s.get("name") for s in names.iter() if s.tag.endswith("sheet")] == ["개설 과목", "분반", "미개설 과목"]


def test_단과대_관리자는_맡은_단과대의_학부만_본다():
    college = enter("college", "디자인대학")
    page = college.get("/api/admin/demand").json()
    assert [c["name"] for c in page["colleges"]] == ["디자인대학"] and page["division"] == "글로벌패션산업학부"
    assert college.get("/api/admin/demand", params={"division": CS}).status_code == 404
    student("2571001", 2025, None, "design-5133")  # 처음에는 학생이 가장 많은 학부가 나온다
    assert college.get("/api/admin/demand").json()["division"] == "ICT디자인학부"
    assert enter("community").get("/api/admin/demand").status_code == 403


# ---------- 학생 통계 ----------
def crowd():
    """빅데이터 × 모바일 7명, 빅데이터 × 웹공학 3명, 디자인 × 경제 5명, 트랙 없는 학생 1명."""
    for n in range(7):
        student(f"s-bm{n}", 2023 + n % 2, BIG if n < 5 else MOBILE, MOBILE if n < 5 else BIG)
    for n in range(3):
        student(f"s-bw{n}", 2024, BIG, WEB)
    for n in range(5):
        student(f"s-de{n}", 2024, DESIGN, ECONOMY)
    student("s-none", 2026, None)


def test_트랙_조합은_순서를_가리지_않고_작은_조합은_이름을_보이지_않는다(monkeypatch):
    monkeypatch.setattr(demo, "enabled", lambda: True)
    crowd()
    master = enter()
    page = master.get("/api/admin/stats/tracks").json()
    assert (page["students"], page["small"]) == (15, 1)
    assert "웹공학트랙" not in str([r["tracks"] for r in page["items"]])  # 3명뿐인 조합의 이름은 어디에도 없다
    big, design = page["items"]
    assert (big["tracks"], big["count"], big["percent"]) == (["모바일소프트웨어트랙", "빅데이터트랙"], 7, 47)
    # 1트랙은 빅데이터 5명, 모바일 2명이고 학번은 4명과 3명이다. 나누면 작은 수가 드러나 보이지 않는다
    assert big["first"] == [] and big["cohorts"] == []
    assert (design["tracks"], design["count"]) == (["패션마케팅트랙", "기업ㆍ경제분석트랙"], 5)
    assert design["cohorts"] == [{"cohort": 2024, "count": 5}]
    it = master.get("/api/admin/stats/tracks", params={"college": "IT공과대학"}).json()
    assert it["students"] == 10 and [r["count"] for r in it["items"]] == [7]
    one = master.get("/api/admin/stats/tracks", params={"cohort": 2023}).json()
    assert (one["students"], one["items"], one["small"]) == (None, [], 1)  # 4명뿐이라 보이지 않는다
    nobody = master.get("/api/admin/stats/tracks", params={"cohort": 2020}).json()
    assert (nobody["students"], nobody["items"], nobody["small"]) == (0, [], 0)


def test_나눈_수에서_작은_것은_합쳐서_전체에서_빼도_알_수_없다():
    assert stats.fold({2023: 4, 2024: 3}) == []
    assert stats.fold({2023: 30, 2024: 3, 2025: 1}) == []  # 합쳐도 4명이라 드러난다
    assert stats.fold({2023: 30, 2024: 8, 2025: 2}) == [(2023, 30), (None, 10)]
    assert stats.fold({2023: 30, 2024: 8}) == [(2023, 30), (2024, 8)]
    assert stats.fold({2023: 6, 2024: 2}) == []


def test_학기마다_많이_한_활동을_묶어_세고_5명이_안_되는_활동은_보이지_않는다(monkeypatch):
    monkeypatch.setattr(demo, "enabled", lambda: True)
    crowd()
    for n in range(7):
        no = f"s-bm{n}"
        activity(
            no, [(1, 1, "비교과", f"{2025 + n % 2}-2 English Corner", None), (2, 2, "교외", "가상 공모전", "공모전")]
        )
        activity(no, [(4, 1, "자격증", "정보처리기사", None), (4, 1, "비교과", stats.PLACEHOLDER, None)], kind="main")
    for n in range(3):
        activity(f"s-bw{n}", [(1, 1, "자격증", "SQL 개발자(SQLD)", None)])
    master = enter()
    done = master.get("/api/admin/stats/activities").json()["terms"]
    assert len(done) == 8 and (done[0]["year"], done[0]["term"]) == (1, 1)
    assert done[0]["items"] == [{"lane": "비교과", "name": "English Corner", "count": 7}]  # 학기 표시를 떼고 묶는다
    assert done[3]["items"] == [{"lane": "교외", "name": "공모전", "count": 7}]
    only = master.get("/api/admin/stats/activities", params={"lane": "자격증"}).json()["terms"]
    assert all(t["items"] == [] for t in only)  # SQLD는 3명뿐이다
    planned = master.get("/api/admin/stats/activities", params={"mode": "planned"}).json()["terms"]
    assert planned[6]["items"] == [{"lane": "자격증", "name": "정보처리기사", "count": 7}]
    one = master.get("/api/admin/stats/activity", params={"kind": "비교과", "name": "English Corner"}).json()
    assert one["terms"][0] == {"year": 1, "term": 1, "count": 7} and one["terms"][1]["count"] == 0
    assert one["pairs"] == [{"tracks": ["모바일소프트웨어트랙", "빅데이터트랙"], "count": 7}]
    file = master.get("/api/admin/stats/activities.xlsx")
    assert file.status_code == 200 and file.headers["content-type"] == xlsx.MIME


def test_고른_학생이_몇_명_안_되면_활동을_했는지도_알_수_없다(monkeypatch):
    monkeypatch.setattr(demo, "enabled", lambda: True)
    crowd()
    activity("s-bw0", [(3, 1, "자격증", "정보처리기사", None)])

    def terms(**params):
        asked = {"kind": "자격증", "name": "정보처리기사", **params}
        page = enter(email=f"{len(params)}@example.com").get("/api/admin/stats/activity", params=asked).json()
        return [t["count"] for t in page["terms"]]

    # 웹공학트랙은 3명뿐이다. 0명인 학기를 보여주면 누가 3학년 1학기에 땄는지 짐작할 수 있다
    assert terms(unit=WEB) == [None] * 8
    # 여러 명 가운데 몇 명이 했는지는 그 학기만 비운다
    assert terms() == [0, 0, 0, 0, None, 0, 0, 0]


def test_단과대_관리자는_맡은_단과대의_통계만_본다(monkeypatch):
    monkeypatch.setattr(demo, "enabled", lambda: True)
    crowd()
    for n in range(5):
        activity(f"s-de{n}", [(1, 1, "비교과", "디자인 전시", None)])
        activity(f"s-bm{n}", [(1, 1, "비교과", "코딩 캠프", None)])
    college, params = enter("college", "IT공과대학"), {"college": "디자인대학"}
    assert [r["count"] for r in college.get("/api/admin/stats/tracks").json()["items"]] == [7]
    first = college.get("/api/admin/stats/activities").json()["terms"][0]["items"]
    assert [(i["name"], i["count"]) for i in first] == [("코딩 캠프", 5)]
    one = college.get("/api/admin/stats/activity", params={"kind": "비교과", "name": "디자인 전시"}).json()
    assert one["terms"][0]["count"] == 0 and one["pairs"] == []
    for path in ("tracks", "tracks.xlsx", "activities", "activities.xlsx", "activity?kind=비교과&name=디자인 전시"):
        url = f"/api/admin/stats/{path}"
        joined = {**params, "kind": "비교과", "name": "디자인 전시"} if "?" in path else params
        assert college.get(url.split("?")[0], params=joined).status_code == 403, path
        assert enter("community", email=f"{len(path)}@example.com").get(url).status_code == 403, path


def test_비교과_이름에서_학기와_머리표를_뗀다():
    for raw, bare in (
        ("2026학년도 2학기 전공설계지도(AA) 상담", "전공설계지도(AA) 상담"),
        ("2026-2 선배와의 만남: 소규모 트랙 멘토링", "선배와의 만남: 소규모 트랙 멘토링"),
        ("2026학년도 동계 한성영어캠프", "한성영어캠프"),
        ("2026-동계 Life Design School", "Life Design School"),
        ("[재맞고] 2026-2 커리어로드맵 경진대회", "커리어로드맵 경진대회"),
        ("2026-2학기 AI와 법제도 특강 시리즈", "AI와 법제도 특강 시리즈"),
        ("English Corner", "English Corner"),
    ):
        assert stats.label("비교과", raw, None) == bare, raw
    assert stats.label("교외", "가상 회사 인턴", "인턴십") == "인턴십"


# ---------- 자동 작업 ----------
def test_실행_기록과_상태를_보여주고_사진_정리를_지금_돌린다():
    now = datetime.now(UTC)
    rows = [
        ("programs", "ok", "27건 반영, 상세 화면 3건을 새로 읽음, 오래된 0건을 지움", 3),
        ("lectures", "failed", "LecturesRejected: 강의가 있던 전공이 비었습니다.\n- 빅데이터트랙: 78개 → 0개", 2),
        (
            "lectures",
            "ok",
            "2026-2: 분반 1489개 반영\n강의가 많이 줄어든 전공이 있습니다.\n- 패션마케팅트랙: 22개 → 14개 (8개 줄어듦)",
            1,
        ),
        ("lectures", "blocked", "CrawlBlocked: 학교가 요청을 막았습니다.", 0.5),
        ("programs", "failed", "KeyError: 'title'", 5),
        ("photos", "failed", "사진 3장, 숨긴 글 1개를 지움\n사진 2장은 지우지 못함", 6),
        ("photos", "failed", "OperationalError", 7),
    ]
    with store.engine.begin() as conn:
        for name, status, detail, hours in rows:  # 몇 시간 전에 돌았는지
            at = now - timedelta(hours=hours)
            values = {"started_at": at, "finished_at": at + timedelta(seconds=16), "status": status, "detail": detail}
            conn.execute(insert(db.job_run).values(name=name, slot=at.astimezone(KST).isoformat(), **values))
        stuck = now - timedelta(hours=3)
        conn.execute(insert(db.job_run).values(name="lectures", slot="old", started_at=stuck, status="running"))
    master = enter()
    page = master.get("/api/admin/jobs").json()
    assert [(j["label"], j["times"], j["runnable"]) for j in page["jobs"]] == [
        ("비교과 수집", ["05:00", "12:00"], False),
        ("강의 수집", ["04:30", "05:30", "06:30"], False),
        ("사진 정리", ["04:30"], True),
    ]
    blocked, shrunk, emptied, saved, stuck, broken, partly, down = page["runs"]  # 최근 것부터
    assert (blocked["label"], blocked["status"], blocked["note"]) == (
        "강의 수집",
        "blocked",
        "학교가 요청을 막았습니다.",
    )
    assert (shrunk["status"], shrunk["saved"], shrunk["seconds"]) == ("check", 1489, 16)
    assert shrunk["majors"] == [{"name": "패션마케팅트랙", "before": 22, "after": 14}]
    assert (emptied["status"], emptied["note"]) == ("failed", "강의가 있던 전공이 비었습니다.")
    assert emptied["majors"] == [{"name": "빅데이터트랙", "before": 78, "after": 0}]
    assert (saved["label"], saved["status"], saved["saved"], saved["majors"]) == ("비교과 수집", "ok", 27, [])
    assert (stuck["status"], stuck["seconds"], stuck["note"]) == ("failed", None, None)  # 끝나지 않은 채 오래 지났다
    # 뜻하지 않은 오류의 내용은 보이지 않는다
    assert [(r["status"], r["note"]) for r in (broken, down)] == [("failed", None)] * 2
    assert (partly["note"], partly["photos"], partly["posts"]) == ("사진 2장은 지우지 못함", 3, 1)
    assert master.post("/api/admin/jobs/photos/run").json() == {"ok": True}
    newest = master.get("/api/admin/jobs").json()["runs"][0]
    assert (newest["label"], newest["status"], newest["photos"], newest["posts"]) == ("사진 정리", "ok", 0, 0)
    assert enter("college", "IT공과대학").get("/api/admin/jobs").status_code == 403
    assert enter("community").post("/api/admin/jobs/photos/run").status_code == 403


def test_사진을_다_지우지_못하면_실패로_남기고_까닭을_보여준다(monkeypatch):
    community.add_photo("0" * 32, student("2471002", 2024, BIG), 10, 10)
    monkeypatch.setattr(community, "UNUSED_KEEP", timedelta(0))

    def broken(_):
        raise PhotosUnavailable

    monkeypatch.setattr(clean_photos.photos, "delete", broken)
    master = enter()
    assert master.post("/api/admin/jobs/photos/run").json() == {"ok": False}
    (run,) = master.get("/api/admin/jobs").json()["runs"]
    assert (run["status"], run["note"], run["photos"]) == ("failed", "사진 1장은 지우지 못함", 0)
    monkeypatch.undo()
    monkeypatch.setattr(community, "UNUSED_KEEP", timedelta(0))
    assert master.post("/api/admin/jobs/photos/run").json() == {"ok": True}  # 다음에 다시 지운다
