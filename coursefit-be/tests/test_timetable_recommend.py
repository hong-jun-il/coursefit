"""시간표 추천: 꼭 지키는 것과 순위. 강의와 교수는 모두 가상이다."""

import pytest
from fastapi.testclient import TestClient

from app.catalog import get_catalog, ipp_only
from app.lectures import build
from app.main import app
from app.rules import timetable_recommend as rec
from app.rules.timetable import overlaps
from app.store import store
from tests.students import load
from tests.test_api import finish_confirmed, login
from tests.test_lectures import course, term

JUNIOR = "2471002"  # 24학번 모바일소프트웨어 × 빅데이터, 주간, 2026년 2학기에 3학년 2학기


def at(day, start, hours=1.5):
    return {"day": day, "start": int(start * 60), "end": int((start + hours) * 60)}


def lesson(code, section="A", *times):
    return {
        "id": hash((code, section)) % 100000,
        "code": code,
        "section": section,
        "name": f"과목 {code}",
        "professor": "김가상",
        "method": "대면수업",
        "times": list(times),
    }


def major(code, category, *sections, slot=1, credits=3, must=False, name=None):
    rows = [{**s, "name": name or s["name"]} for s in sections]
    return rec.Course(code, name or f"과목 {code}", credits, "major", {slot: category}, None, must, sections=rows)


def liberal(code, kind, *sections, must=False):
    category = {"lbasic": "교필", "lsel": "선필교", "lfree": "일교"}[kind]
    return rec.Course(code, f"과목 {code}", 3, kind, {}, category, must, sections=list(sections))


def need(required=6, subtotal=12, selective=0, liberal_total=0, total=30):
    lib = {"basic": 0, "selective": selective, "total": liberal_total, "need": liberal_total, "areas": 0}
    return {
        "taken": set(),
        "tracks": {1: {"unit_id": "t1", "basic": 0, "required": required, "subtotal": subtotal}},
        "liberal": lib,
        "total": total,
        "free": max(0, total - subtotal - liberal_total),
        "remaining": max(total, subtotal + liberal_total),
    }


def codes(result):
    return {s["code"] for s in result["sections"]}


# ---------- 꼭 지키는 것 ----------
def test_최대_학점을_넘지_않고_모자라도_나온다():
    courses = [major(f"E{n}", "전선", lesson(f"E{n}", "A", at(n, 9))) for n in range(5)]
    results = rec.recommend(courses, need(), rec.Options(cap=9))
    assert results[0]["credits"] == 9 and len(results[0]["sections"]) == 3
    # 과목이 둘뿐이면 6학점짜리 시간표가 나온다
    assert rec.recommend(courses[:2], need(), rec.Options(cap=18))[0]["credits"] == 6


def test_겹치는_분반과_이름이_같은_과목은_함께_넣지_않는다():
    courses = [
        major("A", "전필", lesson("A", "A", at(0, 9))),
        major("B", "전필", lesson("B", "A", at(0, 10))),  # A와 겹친다
        major("C", "전선", lesson("C", "A", at(1, 9)), name="과목 A"),  # A와 이름이 같다
    ]
    for result in rec.recommend(courses, need(), rec.Options(cap=18)):
        assert not {"A", "B"} <= codes(result) and not {"A", "C"} <= codes(result)
        sections = result["sections"]
        assert not any(overlaps(a["times"], b["times"]) for i, a in enumerate(sections) for b in sections[i + 1 :])


def test_꼭_넣을_과목은_모두_넣고_서로_겹치면_결과가_없다():
    free = major("A", "전필", lesson("A", "A", at(0, 9)))
    wanted = major("X", "전선", lesson("X", "A", at(0, 9)), must=True)  # A와 겹친다
    results = rec.recommend([free, wanted], need(), rec.Options(cap=18, must=["X"]))
    assert results and all("X" in codes(r) and "A" not in codes(r) for r in results)
    clash = major("Y", "전선", lesson("Y", "A", at(0, 9.5)), must=True)
    assert rec.recommend([wanted, clash], need(), rec.Options(cap=18, must=["X", "Y"])) == []


# ---------- 순위 ----------
def test_전공필수가_전공선택보다_전공이_교양보다_먼저다():
    courses = [
        major("R", "전필", lesson("R", "A", at(0, 9))),
        major("E", "전선", lesson("E", "A", at(1, 9))),
        liberal("L", "lsel", lesson("L", "A")),  # 시간이 없는 온라인 강의라 등교일이 늘지 않는다
    ]
    first, second, third = rec.recommend(courses, need(selective=3, liberal_total=3), rec.Options(cap=3))[:3]
    assert (codes(first), codes(second), codes(third)) == ({"R"}, {"E"}, {"L"})


def test_등교일이_적고_빈_시간이_적은_것이_먼저다():
    courses = [
        major("A", "전필", lesson("A", "A", at(0, 9))),
        # B는 같은 날 바로 이어지는 분반, 같은 날 한참 뒤의 분반, 다른 날의 분반이 있다
        major("B", "전필", lesson("B", "A", at(1, 9)), lesson("B", "B", at(0, 15)), lesson("B", "C", at(0, 10.5))),
    ]
    best = rec.recommend(courses, need(), rec.Options(cap=18))[0]
    assert {(s["code"], s["section"]) for s in best["sections"]} == {("A", "A"), ("B", "C")}
    assert best["days"] == [0] and best["gap"] == 0


def test_같은_과목_구성은_한_번만_나온다():
    courses = [
        major(f"E{n}", "전선", lesson(f"E{n}", "A", at(n, 9)), lesson(f"E{n}", "B", at(n, 13))) for n in range(4)
    ]
    results = rec.recommend(courses, need(), rec.Options(cap=6, limit=10))
    seen = [frozenset(codes(r)) for r in results]
    assert len(seen) == len(set(seen)) == 10  # 4과목에서 둘을 고르는 6가지와, 하나만 고르는 4가지
    assert [r["credits"] for r in results] == sorted((r["credits"] for r in results), reverse=True)


def test_순위대로_10개까지만_찾는다(monkeypatch):
    """하나 찾을 때마다 새로 풀어서, 개수가 그대로 CPU가 된다."""
    courses = [major(f"E{n}", "전선", lesson(f"E{n}", "A", at(n, 9))) for n in range(5)]
    solves = []
    solver = rec.cp_model.CpSolver
    monkeypatch.setattr(solver, "solve", lambda self, m, run=solver.solve: (solves.append(1), run(self, m))[1])
    more = rec.recommend(courses, need(), rec.Options(cap=9, limit=20))  # 하나부터 셋까지 고르는 25가지가 있다
    solves.clear()
    results = rec.recommend(courses, need(), rec.Options(cap=9))
    assert len(more) == 20 and len(results) == len(solves) == 10
    keys = ("remaining", "days", "gap", "credits")
    assert [[len(r[k]) if k == "days" else r[k] for k in keys] for r in results] == [
        [len(r[k]) if k == "days" else r[k] for k in keys] for r in more[:10]
    ]


def test_알아서_채우는_교양은_부족한_만큼만_넣는다():
    courses = [liberal(f"L{n}", "lsel", lesson(f"L{n}", "A", at(n, 9))) for n in range(4)]
    # 교양 3학점과, 어떤 과목으로 채워도 되는 졸업학점 2학점이 부족하다
    short = need(required=0, subtotal=0, selective=3, liberal_total=3, total=5)
    best = rec.recommend(courses, short, rec.Options(cap=18))[0]
    assert best["credits"] == 6 and best["remaining"] == 0


def test_졸업학점만_부족하면_전공과_교양_가운데_등교일이_늘지_않는_것을_넣는다():
    wanted = major("R", "전필", lesson("R", "A", at(2, 18)), must=True)
    courses = [
        wanted,
        major("E", "전선", lesson("E", "A", at(4, 10))),  # 금요일에만 열린다
        liberal("L", "lsel", lesson("L", "A", at(2, 16.5))),  # 같은 수요일, 바로 앞 시간
    ]
    # 전공필수 3학점과 졸업학점 2학점이 부족하다. 전공의 다른 줄과 교양은 다 채웠다
    short = need(required=3, subtotal=3, total=5)
    best = rec.recommend(courses, short, rec.Options(cap=18, must=["R"]))[0]
    assert codes(best) == {"R", "L"} and best["days"] == [2]


def test_다시_듣는_과목은_졸업요건을_메우지_않는다():
    again = major("W", "전필", lesson("W", "A", at(2, 19.5)), must=True)
    again.retake = True
    courses = [again, major("R", "전필", lesson("R", "A", at(2, 18))), major("E", "전선", lesson("E", "A", at(2, 15)))]
    short = need(required=3, subtotal=3, total=5)
    best = rec.recommend(courses, short, rec.Options(cap=18, must=["W"]))[0]
    # 재수강과 전공필수만으로는 2학점이 모자라서 한 과목을 더 넣는다
    assert codes(best) == {"W", "R", "E"} and best["remaining"] == 0
    assert best["credits"] == 9  # 최대 학점에는 재수강도 들어간다


def test_영어_강의와_유학생용_한국어_과목은_알아서_넣지_않는다():
    def row(code, name):
        unit = {"unit_id": None, "major_name": "선택필수교양", "category": "선필교", "grade": 0, "credits": 3}
        extra = {"units": [unit], "day_night": "합", "remark": "", "grade_limit": None}
        return {**lesson(code, "A", at(0, 9)), "name": name, **extra}

    rows = [
        row("G1", "가상 교양"),
        row("G2", "AI와 가상 사회"),  # 영문자로 시작해도 한글 이름이면 넣는다
        row("G3", "Virtual Rising: Power and the Future"),
        row("G4", "Practical Virtual Speaking(실전 말하기 연습)"),
        row("G5", "한국어 회화"),
    ]
    student, catalog = load()[JUNIOR], get_catalog()
    short = {**need(required=0, subtotal=0, selective=6, liberal_total=6), "tracks": {}}
    found, _ = rec.candidates(student, catalog, rows, short, rec.Options(cap=18))
    assert {c.code for c in found} == {"G1", "G2"}
    # 꼭 넣을 과목으로 고르면 넣는다
    found, missed = rec.candidates(student, catalog, rows, short, rec.Options(cap=18, must=["G3", "G5"]))
    assert {"G3", "G5"} <= {c.code for c in found} and missed == []


# ---------- 화면 ----------
@pytest.fixture
def client():
    store.reset()
    return TestClient(app)


def open_track(unit_id, major_code, name, day):
    """그 트랙의 편성표 과목을 모두 연다. 과목마다 요일이 같은 두 분반을 둔다."""
    catalog = get_catalog()
    rows = []
    for n, r in enumerate(c for c in catalog.unit_courses(unit_id) if c["code"] and not ipp_only(c)):
        period = n % 6 * 2 + 1
        kind = {"basic": "전기", "required": "전필", "elective": "전선"}[r["category"]]
        for section, weekday in (("A", day), ("B", "금")):
            rows.append(
                course(
                    r["code"],
                    section,
                    kwamokname=r["name"],
                    isugubun=kind,
                    haknean=str(r["year"] or 1),
                    classroom=f"공학관101  {weekday}{period}~{period + 1}",
                )
            )
    return (major_code, name, rows)


def open_lectures():
    student = load()[JUNIOR]
    mobile = open_track(student.program.track1, "V021", "모바일소프트웨어트랙", "월")
    big = open_track(student.program.track2, "V022", "빅데이터트랙", "화")
    online = {"isugubun": "선필교", "haknean": "전학년", "classroom": "", "kwamok_gubun": "온라인100%"}
    liberal_rows = [course(f"GEN9{n}", "A", kwamokname=f"가상 교양 {n}", **online) for n in range(3)]
    store.sync_lectures(build(term(mobile, big, ("L331", "선택필수교양", liberal_rows)), get_catalog()))


def ask(client, h, **body):
    r = client.post("/api/timetable/recommend", headers=h, json={"term": "2026-2", "cap": 18, **body})
    assert r.status_code == 200, r.text
    return r.json()["results"]


def test_추천_옵션은_최대_학점과_로드맵의_그_학기_과목을_준다(client):
    h = finish_confirmed(client, JUNIOR)
    open_lectures()
    view = client.get("/api/timetable/recommend", headers=h).json()
    assert (view["term"], view["year"], view["semester"]) == ("2026-2", 3, 2)
    assert view["cap"]["base"] == 18 and view["cap"]["max"] in (18, 21)
    assert view["courses"] and all(c["code"] and c["name"] for c in view["courses"])
    assert client.get("/api/timetable/recommend").status_code == 401


def test_입학_전_학기의_추천_옵션에는_학년이_없다(client):
    h, _ = login(client, "2771006")  # 2027년 1학기에 입학하는 새내기
    open_lectures()  # 강의시간표는 2026년 2학기 것뿐이다
    view = client.get("/api/timetable/recommend", headers=h).json()
    assert (view["term"], view["label"], view["year"], view["semester"]) == ("2026-2", "2026년 2학기", None, None)


def test_추천은_들은_과목을_빼고_조건을_지킨다(client):
    h = finish_confirmed(client, JUNIOR)
    open_lectures()
    student = load()[JUNIOR]
    taken = {c.code for c in student.courses if (c.taken_year, c.taken_term) != (2026, 2)}
    results = ask(client, h)
    assert results and results[0]["credits"] <= 18
    for result in results:
        assert not codes(result) & taken
        assert len(codes(result)) == len(result["sections"])
    # 금요일을 빼면 금요일 분반이 들어가지 않는다
    for result in ask(client, h, blocked=[{"day": 4, "start": 0, "end": 1440}]):
        assert all(t["day"] != 4 for s in result["sections"] for t in s["times"])
    # 온라인 강의를 끄면 시간이 없는 강의가 들어가지 않는다
    for result in ask(client, h, online=False):
        assert all(s["times"] for s in result["sections"])


def test_꼭_넣을_과목만_넣을_수도_있다(client):
    h = finish_confirmed(client, JUNIOR)
    open_lectures()
    wanted = [c["code"] for c in client.get("/api/timetable/recommend", headers=h).json()["courses"]][:2]
    results = ask(client, h, must=wanted, fill=False)
    assert len(results) == 1 and codes(results[0]) == set(wanted)
    # 열리지 않은 과목을 꼭 넣으라고 하면 결과가 없다
    assert ask(client, h, must=["NOPE01"]) == []


def test_추천받은_시간표를_담으면_그_학기_시간표가_바뀐다(client):
    h = finish_confirmed(client, JUNIOR)
    open_lectures()
    first, second = ask(client, h)[:2]

    def take(result):
        ids = [s["id"] for s in result["sections"]]
        return client.post("/api/timetable/recommend/take", headers=h, json={"term": "2026-2", "lecture_ids": ids})

    assert {s["id"] for s in take(first).json()["sections"]} == {s["id"] for s in first["sections"]}
    assert {s["id"] for s in take(second).json()["sections"]} == {s["id"] for s in second["sections"]}
    clash = [first["sections"][0]["id"], first["sections"][0]["id"] + 100000]
    r = client.post("/api/timetable/recommend/take", headers=h, json={"term": "2026-2", "lecture_ids": clash})
    assert r.status_code == 409
