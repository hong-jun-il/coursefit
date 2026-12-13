"""규칙 엔진 테스트. 기대값은 종합정보시스템 '교육과정 이수 현황' 화면과 같은 구조의 가상 학생 데이터에서 나온다."""

import pytest

from app.catalog import get_catalog
from app.models import InterestTest, Onboarding, Program
from app.rules import draft, flow, interest
from app.rules.graduation import check, simulate
from tests.students import load

WEB, BIGDATA, MOBILE = "eng-4910", "eng-4896", "eng-4889"


@pytest.fixture
def catalog():
    return get_catalog()


@pytest.fixture
def students():
    return load()


def test_21학번_웹공학_빅데이터_판정(catalog, students):
    r = check(students["2171001"], catalog)
    t1, t2 = r["tracks"]
    assert r["total"]["earned"] == 125
    assert (t1["basic"]["earned"], t1["required"]["earned"], t1["subtotal"]["earned"]) == (3, 15, 45)
    assert (t2["basic"]["earned"], t2["required"]["earned"], t2["subtotal"]["earned"]) == (3, 12, 36)
    assert t2["required"]["short"] == 3 and t2["subtotal"]["short"] == 3
    # 19~23학번 교양: 필수 8, 선택필수 7 이상, 3개 분야
    lib = r["liberal"]
    assert (lib["basic"]["earned"], lib["basic"]["required"]) == (10, 8)
    assert (lib["selective"]["earned"], lib["areas"]["earned"], lib["areas"]["required"]) == (12, 3, 3)
    assert (lib["total"]["earned"], lib["total"]["required"]) == (32, 28)
    # 남은 것은 빅데이터 전공필수 1과목과 그 외 2학점
    assert r["remaining_credits"] == 5 and r["free_credits_needed"] == 2


def test_24학번은_교양_31학점_기준(catalog, students):
    r = check(students["2471002"], catalog)
    lib = r["liberal"]
    assert (lib["basic"]["required"], lib["selective"]["required"], lib["total"]["required"]) == (13, 15, 31)
    assert lib["areas"] == {"earned": 4, "required": 4, "met": True, "names": lib["areas"]["names"]}
    assert lib["total"]["earned"] == 28
    t1, t2 = r["tracks"]
    assert (t1["subtotal"]["earned"], t1["subtotal"]["in_progress"]) == (30, 6)
    assert (t2["subtotal"]["earned"], t2["subtotal"]["in_progress"]) == (24, 6)
    # 두 트랙의 전공기초가 같은 과목(컴퓨터프로그래밍): 양쪽 인정으로 가정하고 그 사실을 알린다
    assert t2["basic"]["earned"] == 0 and t2["basic"]["met"] and t2["basic_shared"]
    assert any("전공기초" in n for n in r["notes"])


def test_트랙을_바꾸면_이수구분이_바뀐다(catalog, students):
    s = students["2171001"]
    r = simulate(s, Program(track1=MOBILE, track2=BIGDATA, status="planned"), catalog)
    changed = {c["name"]: (c["from"], c["to"]) for c in r["changes"]}
    assert changed == {
        "웹프로그래밍기초": ("전기", "일선"),
        "웹프로그래밍": ("전필", "일선"),
        "웹서버프로그래밍": ("전필", "전선"),
        "웹프레임워크1": ("전필", "일선"),
        "웹프레임워크2": ("전필", "일선"),
        "웹공학 캡스톤디자인": ("전필", "일선"),
    }
    # 웹프로그래밍은 빅데이터 편성표에 전공선택으로 있어 2트랙으로 옮길 수 있다
    assert next(c for c in r["changes"] if c["name"] == "웹프로그래밍")["movable_to"] == 2
    t1 = r["after"]["tracks"][0]
    assert (t1["required"]["earned"], t1["elective"]["earned"], t1["subtotal"]["earned"]) == (0, 30, 30)
    assert t1["need"] == 15 and r["after"]["tracks"][1]["subtotal"]["earned"] == 36


def test_이수유형을_바꾸면_요구학점이_바뀐다(catalog, students):
    s = students["2471002"]
    r = check(s, catalog, Program(type="conv2", track1=MOBILE, track2=BIGDATA, status="planned"))
    assert [t["subtotal"]["required"] for t in r["tracks"]] == [57, 21]
    assert r["tracks"][1]["required"]["required"] == 12


@pytest.mark.parametrize(
    ("student_no", "branch"),
    [
        ("2171001", "confirmed"),
        ("2471002", "confirmed"),
        ("2771003", "freshman"),
        ("2671004", "first_year_done"),
        ("2771005", "undeclared"),
        ("2771006", "dept_major"),
    ],
)
def test_갈래_결정(catalog, students, student_no, branch):
    assert flow.decide_branch(students[student_no], catalog) == branch


def test_단계는_데이터로_완료를_판단한다(catalog):
    ob = Onboarding(branch="freshman", consent=True)
    assert flow.state(ob, catalog)["current"] == "rules"
    ob.way, ob.passed = "browse", ["rules"]
    assert [s["id"] for s in flow.state(ob, catalog)["steps"]] == ["rules", "browse", "combos"]
    ob.way = "test"
    assert flow.state(ob, catalog)["current"] == "test"


def test_흥미_탐색_상위_두_유형(catalog):
    answers = dict.fromkeys(range(1, 13), 0) | {5: 2, 11: 2, 2: 2, 8: 1}
    r = interest.test_result(InterestTest(answers=answers), catalog)
    assert [t["code"] for t in r["top"]] == ["E", "I"] and not r["needs_choice"]


def test_흥미_탐색_동점이면_고르게_한다(catalog):
    answers = dict.fromkeys(range(1, 13), 0) | {5: 2, 11: 2, 2: 1, 3: 1, 4: 1}  # E 4점, I·A·S 1점
    r = interest.test_result(InterestTest(answers=answers), catalog)
    assert r["needs_choice"] and r["choose_count"] == 1
    assert [t["code"] for t in r["fixed"]] == ["E"] and len(r["candidates"]) == 3
    picked = interest.test_result(InterestTest(answers=answers, chosen=["S"]), catalog)
    assert [t["code"] for t in picked["top"]] == ["E", "S"] and not picked["needs_choice"]


def test_2트랙_후보는_가이드북_연계트랙(catalog):
    g = interest.second_track_groups("sclscn-5330", catalog)  # 기업경영
    assert g["verified"]
    assert [u["name"] for u in g["groups"]["mix"]] == [
        "패션마케팅트랙",
        "영미언어정보트랙",
        "문학문화콘텐츠학과",
    ]
    assert g["groups"]["mix"][2]["restriction"] == "quota30"


def test_초안은_편성_학기에_맞춰_넣는다(catalog, students):
    p = draft.plan(students["2171001"], catalog)
    assert len(p["terms"]) == 1
    assert p["graduation"] == {"year": 2027, "month": 8, "delayed": False, "unplaced_credits": 0.0}
    majors = [i for i in p["terms"][0]["items"] if i["code"]]
    assert len(majors) == 1 and majors[0]["reason"] == "2트랙 전공필수"
    assert "1학기 편성" in majors[0]["offered"]  # 2027년 1학기에 듣는다
    assert p["terms"][0]["credits"] == 5

    p = draft.plan(students["2471002"], catalog)
    assert [t["label"] for t in p["terms"]] == ["4학년 1학기", "4학년 2학기"]
    assert all(t["credits"] <= 18 for t in p["terms"])
    for t in p["terms"]:  # 1학기 편성 과목은 1학기에만
        for i in t["items"]:
            if i["offered"]:
                assert f"{t['calendar_term']}학기 편성" in i["offered"]


def test_초안은_교양필수를_과목_이름으로_넣는다(catalog, students):
    # 24학번 이후는 교양필수 5과목이 정해져 있다. 상상력인재학부는 한성 이마기난스 대신 창의융합 전공탐색.
    p = draft.plan(students["2771006"], catalog, Program(type="intensive", track1="hmnart-5650", status="planned"))
    names = [i["name"] for t in p["terms"] for i in t["items"] if i["reason"].startswith("교양필수")]
    assert sorted(names) == sorted(
        [
            "사고와 표현",
            "영어커뮤니케이션 독해·작문",
            "영어커뮤니케이션 청취·회화",
            "AI와 SW 기초",
            "한성 이마기난스",
        ]
    )
    assert p["terms"][0]["items"][0]["reason"] == "전공기초"  # 전공이 하나면 '1트랙' 같은 말을 붙이지 않는다

    p = draft.plan(students["2771005"], catalog, Program(track1="design-5105", track2="eng-4896", status="planned"))
    names = [i["name"] for t in p["terms"] for i in t["items"] if i["reason"].startswith("교양필수")]
    assert "창의융합 전공탐색" in names and "한성 이마기난스" not in names


def test_초안은_지난_학년_전공선택을_먼저_권하지_않는다(catalog, students):
    program = Program(track1="eng-4889", track2="eng-4896", status="planned")
    p = draft.plan(students["2671004"], catalog, program)  # 2학년 1학기부터 채운다
    first = [i for i in p["terms"][0]["items"] if i["offered"]]
    assert first and all(i["offered"].startswith("2학년 1학기") for i in first)
    assert sum(t["credits"] for t in p["terms"]) + 31 == 130


# ---------- 주야 구분 ----------
ICT, HUMAN = "au-design-ICT디자인학부", "au-hmnart-크리에이티브인문학부"
GAME, KOREAN_EDU = "design-5168", "hmnart-5586"


def test_주간_학생의_1트랙_후보에서_야간_전용_트랙을_뺀다(catalog):
    day = catalog.first_track_options(ICT, "주간")
    assert GAME not in day and len(day) == 6
    assert catalog.first_track_hidden(ICT, "주간") == [GAME]


def test_야간_학생의_1트랙_후보에서_주간_전용_트랙을_뺀다(catalog):
    assert catalog.first_track_options(ICT, "야간") == [GAME]
    night = catalog.first_track_options(HUMAN, "야간")
    assert KOREAN_EDU not in night and len(night) == 6
    assert KOREAN_EDU in catalog.first_track_options(HUMAN, "주간")


def test_주야_전용이_없는_학부와_학과_소속은_그대로다(catalog, students):
    social = catalog.admission_units["au-sclscn-사회과학부"]["unit_ids"]
    assert catalog.first_track_options("au-sclscn-사회과학부", "야간") == social
    assert catalog.first_track_options("au-hmnart-5650", "야간") == ["hmnart-5650"]


def test_상상력인재학부는_학교_전체에서_주야_전용을_뺀다(catalog):
    day = catalog.first_track_options("au-crecon-2762", "주간")
    night = catalog.first_track_options("au-crecon-2762", "야간")
    assert GAME not in day and GAME in night
    assert not set(night) & catalog.day_only


def test_주야_안내_문구(catalog, students):
    from app.api.views import day_night_note

    assert "제2트랙으로만" in day_night_note(students["2771007"], catalog)  # 야간 신입생
    assert day_night_note(students["2771003"], catalog) is None  # 사회과학부 주간: 뺀 트랙이 없다
    ict = students["2771003"].model_copy(update={"admission_unit_id": ICT})
    assert day_night_note(ict, catalog) == "게임그래픽디자인트랙은 야간에만 열려서 제2트랙으로만 고를 수 있어요."


# ---------- 신입생 교양필수 일괄 수강신청 ----------
def _liberal_basic(plan):
    return [(t["year"], i) for t in plan["terms"] for i in t["items"] if i["reason"].startswith("교양필수")]


def test_신입생의_교양필수는_1학년에_고정된다(catalog, students):
    newbie = students["2771006"]  # 27학번, 2027년 1학년 (동양화전공)
    plan = draft.plan(newbie, catalog, Program(type="intensive", track1="hmnart-5650", status="planned"))
    rows = _liberal_basic(plan)
    assert [i["name"] for _, i in rows if i.get("assigned")] != []
    assert all(year == 1 and i["assigned"] for year, i in rows)
    assert sum(i["credits"] for _, i in rows) == 13
    assert all(t["credits"] <= 18 for t in plan["terms"])
    # 전공기초와 선택필수교양은 학생이 직접 신청하므로 고정하지 않는다
    assert not any(i.get("assigned") for t in plan["terms"] for i in t["items"] if "교양필수" not in i["reason"])


def test_이전_학번과_대체_과목은_고정하지_않는다(catalog, students):
    older = students["2671004"]  # 26학번, 2027년에는 2학년
    plan = draft.plan(older, catalog, Program(type="conv1", track1="eng-4889", track2="eng-4910", status="planned"))
    assert not any(i.get("assigned") for t in plan["terms"] for i in t["items"])
    # 같은 1학년이라도 이전 학번이면 일괄 신청 대상이 아니다
    repeat = students["2771006"].model_copy(update={"cohort": 2026})
    plan = draft.plan(repeat, catalog, Program(type="intensive", track1="hmnart-5650", status="planned"))
    assert not any(i.get("assigned") for t in plan["terms"] for i in t["items"])
    # 상상력인재학부의 대체 과목은 일괄 신청 여부를 확인하지 못했다
    undeclared = students["2771005"]
    plan = draft.plan(
        undeclared, catalog, Program(type="conv1", track1="eng-4889", track2="eng-4896", status="planned")
    )
    by_name = {i["name"]: i.get("assigned", False) for _, i in _liberal_basic(plan)}
    assert by_name["창의융합 전공탐색"] is False and by_name["사고와 표현"] is True


def test_초안은_4학년을_넘는_학기를_만들지_않는다(catalog, students):
    # 4학년 2학기를 다니는 중이면 채울 학기가 없다. 모자란 학점은 넣지 못한 것으로 알린다.
    base = students["2171001"]
    now = base.courses[0].model_copy(
        update={"state": "in_progress", "grade": None, "taken_year": 2027, "taken_term": 1, "credits": 0.0}
    )
    senior = base.model_copy(update={"courses": [*base.courses, now]})
    p = draft.plan(senior, catalog)
    assert p["terms"] == []
    assert p["graduation"] == {"year": 2027, "month": 8, "delayed": True, "unplaced_credits": 5.0}
    # 남은 학기가 있는 학생의 초안도 4학년 2학기에서 끝난다
    for sid in ("2471002", "2671004", "2771003"):
        assert all(t["year"] <= 4 and not t["extra"] for t in draft.plan(students[sid], catalog)["terms"])


def test_넣을_자리가_없는_학점은_세어_둔다(catalog, students):
    # 3학년 2학기 수강 중이라 남은 학기는 둘(36학점)이다. 수강 중인 과목을 빼면 그보다 많이 모자란다.
    base = students["2471002"]
    less = base.model_copy(update={"courses": [c for c in base.courses if c.state == "done"][:20]})
    studying = less.model_copy(update={"courses": [*less.courses, base.courses[-1]]})
    assert any(c.state == "in_progress" for c in studying.courses)
    p = draft.plan(studying, catalog)
    assert [t["credits"] <= 18 for t in p["terms"]] == [True, True]
    short = check(studying, catalog)["total"]["short"]
    assert p["graduation"]["delayed"] and p["graduation"]["unplaced_credits"] > 0
    assert sum(t["credits"] for t in p["terms"]) + p["graduation"]["unplaced_credits"] >= short


def test_평점은_소수_셋째_자리에서_버린다():
    from app.models import TakenCourse
    from app.rules.graduation import gpa

    def taken(*grades):
        return [
            TakenCourse(
                code=None, name="과목", credits=credits, grade=grade, category="일선", taken_year=2026, taken_term=1
            )
            for grade, credits in grades
        ]

    assert gpa(taken(("A+", 2), ("A0", 8))) == 4.1  # 부동소수점 때문에 4.09로 잘리면 안 된다
    assert gpa(taken(("A+", 3), ("A0", 3), ("B+", 1))) == 4.14  # 4.142…
    assert gpa(taken(("A0", 3)), 3) == 2.0
    assert gpa([], 3) == 0.0 and gpa([]) is None


def test_직전_학기_성적이_좋으면_3학점을_더_담을_수_있다(catalog, students):
    from app.rules.credit_cap import term_cap
    from app.rules.progress import term_index

    base = students["2471002"]  # 3학년 2학기 수강 중. 직전 학기(2026-1)는 15학점
    current = term_index(base.year, base.term)
    assert term_cap(base, catalog, current) == 18  # 직전 학기 평점이 4.0에 못 미친다

    def with_grades(grade):
        return base.model_copy(
            update={
                "courses": [
                    c.model_copy(update={"grade": grade})
                    if (c.taken_year, c.taken_term) == (2026, 1) and c.grade != "P"
                    else c
                    for c in base.courses
                ]
            }
        )

    best = with_grades("A0")
    assert term_cap(best, catalog, current) == 21
    assert term_cap(best, catalog, current + 1) == 18  # 그다음 학기는 직전 성적이 아직 없다
    assert term_cap(best, catalog, current - 1) == 18
    # F가 있었거나 15학점에 못 미치면 받지 못한다
    assert term_cap(best.model_copy(update={"failed_credits": {"2026-1": 3.0}}), catalog, current) == 18
    fewer = best.model_copy(
        update={
            "courses": [c for i, c in enumerate(best.courses) if (c.taken_year, c.taken_term) != (2026, 1) or i % 2]
        }
    )
    assert term_cap(fewer, catalog, current) == 18


def test_트랙_인증기준_번호와_표를_선택지로_나눈다(catalog):
    certs = catalog.track_certification
    # 산업공학트랙: "다음의 4가지 기준 중 하나 이상" 뒤의 번호 1~4가 선택지 4개가 된다
    industrial = certs["eng-4994"]
    assert industrial["min"] == 1 and len(industrial["options"]) == 4
    # 융합보안학과: 가이드북 표가 한 줄로 뭉친 것을 학과 홈페이지와 대조해 5개로 나눈다
    security = certs["crecon-2789"]
    assert security["min"] == 1
    assert [o["text"] for o in security["options"]][-1] == "정보처리기사 자격증 (보안 엔지니어링 역량만)"
    # AI응용학과: 세 필수요건을 모두 채운다
    ai = certs["crecon-2779"]
    assert ai["min"] == len(ai["options"]) == 3
    # 공공행정트랙: "※ 다음중 택1"은 선택지가 아니라 1개 이상이라는 뜻이다
    public = certs["sclscn-5297"]
    assert public["min"] == 1 and not any("다음" in o["text"] for o in public["options"])
    # 기업ㆍ경제분석트랙: ③(전공 39학점)을 채우고 ①·② 중 하나 → ③을 필수로 적고 2개 이상
    economics = certs["sclscn-5276"]
    assert economics["min"] == 2 and economics["options"][0]["text"] == "전공 39학점 이수 (필수)"
    # 사회과학대학 선택지는 한 줄 길이로 줄였다 (원문은 300자가 넘는 것도 있었다)
    assert all(len(o["text"]) <= 90 for u, r in certs.items() if u.startswith("sclscn") for o in r["options"])
