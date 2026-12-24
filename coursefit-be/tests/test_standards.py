"""관리자가 고치는 기준: 파일의 값, 학교 자료를 읽은 초안, 판정과 로드맵에 쓰이는 모양."""

import json

import pytest

from app import standards as saved
from app.api import home
from app.catalog import DATA, get_catalog, norm
from app.models import Program, TakenCourse
from app.rules import certification, course_plan, demand, draft, plan_requirements, standards
from app.rules.graduation import check
from app.store import store
from tests.students import load

BIG, WEB, ECONOMY, AI, SECURITY = "eng-4896", "eng-4910", "sclscn-5276", "crecon-2779", "crecon-2789"
DRAFTS = json.loads((DATA / "catalog" / "standard_drafts.json").read_text())


@pytest.fixture
def catalog():
    return get_catalog()


@pytest.fixture
def db():
    store.reset()


def put(kind, key, data, name="학사운영팀"):
    """지금 값을 읽고 바로 적용한다."""
    saved.apply(kind, key, data, name, saved.get(kind, key).version)


# ---------- 학번별 졸업요건 ----------
def test_파일의_기준을_나눴다가_합쳐도_판정에_쓰는_값이_같다(catalog):
    for cohort, row in ((2019, catalog.rules["liberal"][1]), (2024, catalog.rules["liberal"][0])):
        rules = catalog.rules_for(cohort)
        assert rules["common"] == catalog.rules["common"]
        assert rules["program_types"] == catalog.rules["program_types"]
        assert all(rules["liberal"][key] == row[key] for key in ("basic", "selective", "areas", "total"))
        names = [c["name"] for c in row["basic_courses"]] if "basic_courses" in row else []
        assert [c["name"] for c in rules["liberal"]["basic_courses"]] == names
    assert catalog.rules_for(2023) == catalog.rules_for(2019) and catalog.rules_for(2030) == catalog.rules_for(2024)
    assert catalog.rules_for(2018) == catalog.rules_for(2017)
    assert catalog.rules_for(2016)["liberal"] is None  # 기준을 모르는 학번


def test_17학번_기준은_학교_표대로다(catalog):
    g = catalog.graduation[2017]
    assert standards.missing(g) == [] and standards.graduation_problem(g) is None
    assert (g["liberal_basic"], standards.liberal_total(g), g["total"]) == (16, 22, 130)
    assert len(g["courses"]) == 8 and sum(c["credits"] for c in g["courses"]) == 16


def test_비어_있거나_합계가_맞지_않으면_적용할_수_없다(catalog):
    good = catalog.graduation[2024]
    assert standards.graduation_problem(good) is None
    blank = {**good, "points": None, "conv2": [57, None]}
    assert standards.missing(blank) == ["융합전공Ⅱ", "비교과"]
    assert standards.graduation_problem(blank) == "융합전공Ⅱ, 비교과 칸을 채워 주세요."
    wrongs = ({"conv1": [39, 36]}, {"total": 100}, {"liberal_basic": 12}, {"basic": 30}, {"minor_required": 20})
    for wrong in wrongs:
        assert standards.graduation_problem({**good, **wrong}), wrong


def test_무엇이_바뀌었는지_적는다(catalog):
    old = catalog.graduation[2024]
    new = {**old, "conv1": [36, 42], "liberal_areas": 3, "gpa": 2.5, "courses": old["courses"][:-1]}
    changes = standards.graduation_changes(old, new)
    assert {"name": "융합전공Ⅰ", "note": "39 + 39학점 → 36 + 42학점"} in changes
    assert {"name": "선택필수교양 영역", "note": "4개 → 3개"} in changes
    assert {"name": "평점", "note": "2 → 2.5"} in changes
    assert {"name": "한성 이마기난스", "note": "교양필수에서 뺌"} in changes
    assert len(changes) == 4
    assert standards.graduation_changes(old, old) == []
    assert standards.graduation_changes(None, new) == [{"name": "기준", "note": "추가"}]


def test_적용한_기준으로_그_학번만_판정한다(db):
    students = load()
    older, newer = students["2171001"], students["2471002"]
    data = {**get_catalog().graduation[2024], "total": 133, "conv1": [42, 39], "conv2": [60, 21], "intensive": 81}
    data["liberal_free"] = 6
    assert standards.graduation_problem(data) is None
    saved.save_draft("graduation", "2024", data, 0)
    assert check(newer, saved.current_catalog())["total"]["required"] == 130  # 임시 저장한 값은 쓰이지 않는다
    put("graduation", "2024", data)
    result = check(newer, saved.current_catalog())
    assert (result["total"]["required"], result["liberal"]["total"]["required"]) == (133, 34)
    assert [t["subtotal"]["required"] for t in result["tracks"]] == [42, 39]
    assert check(older, saved.current_catalog()) == check(older, get_catalog())


def test_18학번의_교양은_17학번_기준으로_판정한다(db):
    student = load()["2171001"].model_copy(update={"cohort": 2018})
    liberal = check(student, saved.current_catalog())["liberal"]
    assert (liberal["basic"]["required"], liberal["total"]["required"]) == (16, 22)
    assert liberal["selective"]["met"] and liberal["areas"]["met"]
    # 선택필수교양이 없던 학번이라 홈과 로드맵의 학점 표에 그 줄이 없다
    result = check(student, saved.current_catalog())
    liberal_row = next(r for r in home._breakdown(result) if r["kind"] == "liberal")
    assert [p["label"] for p in liberal_row["parts"]] == ["필교", "자율"]
    points = {"earned": 0, "required": 800, "saved": 0}
    groups = plan_requirements.requirements(student, {"terms": []}, saved.current_catalog(), points)
    rows = next(g["rows"] for g in groups if g["title"] == "교양")
    assert [r["label"] for r in rows] == ["교필", "자율"]


# ---------- 트랙 졸업 인증 ----------
def test_파일의_인증기준을_필수와_선택으로_나눈다(catalog):
    def read(unit_id):
        return standards.certification_from_file(catalog.track_certification[unit_id])

    economy = read(ECONOMY)
    assert [i["text"] for i in economy["required"]] == ["전공 39학점 이수"]
    assert economy["min"] == 1 and len(economy["optional"]) == 2
    assert economy["optional"][0]["detail"].startswith("토익 600")
    assert read(AI)["min"] == 0 and len(read(AI)["required"]) == 3  # 모두 채우는 것
    assert read(WEB)["min"] == 1 and read(WEB)["required"] == []
    assert read(BIG)["min"] is None  # 몇 개인지 가이드북에 없다


def test_나눴다가_합쳐도_학생에게_보이는_말이_같다(catalog):
    for unit_id, entry in catalog.track_certification.items():
        back = standards.certification_entry(standards.certification_from_file(entry), 2026)
        assert back["min"] == (entry["min"] if entry["options"] else 0), unit_id
        assert [norm(o["text"]) for o in back["options"]] == [norm(o["text"]) for o in entry["options"]], unit_id
        assert [o["kind"] for o in back["options"]] == [o["kind"] for o in entry["options"]], unit_id


def test_트랙마다의_초안은_근거가_있고_그대로_적용할_수_있다(catalog):
    drafts = saved._drafts()["certification"]
    for unit_id, row in DRAFTS["certification"].items():
        assert catalog.units[unit_id]["selectable"] and row["sources"], unit_id
        data = standards.Certification.model_validate(row).model_dump(mode="json")
        assert standards.certification_problem(data) is None, unit_id
    # 초안이 없는 트랙은 지금 값으로 필수와 선택, 채울 개수를 모두 안다
    for unit_id in set(catalog.selectable_units()) - set(drafts):
        data = saved._file_active("certification", unit_id)
        assert standards.certification_problem(data) is None, unit_id
    # 지금 값과 같은 초안은 두지 않는다
    assert all(draft != saved._file_active("certification", unit_id) for unit_id, draft in drafts.items())


def test_학번에_따라_해당하는_항목만_보인다():
    data = saved._drafts()["certification"][SECURITY]
    old, new = (standards.certification_entry(data, cohort) for cohort in (2024, 2025))
    assert (old["min"], len(old["options"])) == (1, 5)
    assert (new["min"], len(new["options"])) == (2, 6)
    assert new["options"][0]["text"] == "산학협력 프로젝트 이수 (필수 · 산학협력 프로젝트형 교과 1과목 이상)"


def test_적용한_인증기준이_학생에게_보인다(db):
    student = load()["2171001"]  # 웹공학 × 빅데이터
    before = certification.tracks(student, None, saved.current_catalog())
    assert before == certification.tracks(student, None, get_catalog())
    assert before[1]["min"] is None
    put("certification", BIG, saved.get("certification", BIG).draft)
    after = certification.tracks(student, None, saved.current_catalog())
    assert after[0] == before[0] and after[1]["min"] == 1
    assert [o["text"] for o in after[1]["options"]] == ["캡스톤디자인 발표회 작품 출품"]


def test_인증기준에서_무엇이_바뀌었는지_적는다():
    old = {
        "required": [{"text": "가", "detail": "", "kind": None, "cohort_from": None}],
        "optional": [{"text": "나", "detail": "", "kind": None, "cohort_from": None}],
        "min": 1,
    }
    new = {
        "required": [{**old["optional"][0]}],
        "optional": [{"text": "다", "detail": "", "kind": None, "cohort_from": None}, old["required"][0]],
        "min": 2,
    }
    assert standards.certification_changes(old, new) == [
        {"name": "나", "note": "고를 항목 → 꼭 할 항목"},
        {"name": "다", "note": "고를 항목에 넣음"},
        {"name": "가", "note": "꼭 할 항목 → 고를 항목"},
        {"name": "고를 항목", "note": "2개 이상"},
    ]
    assert standards.certification_changes(new, {**new, "min": None}) == [{"name": "고를 항목", "note": "개수 비움"}]


def test_인증기준이_잘못되면_적용할_수_없다():
    item = {"text": "가", "detail": "", "kind": None, "cohort_from": None}
    other = {**item, "text": "나"}
    for required, optional, count in (([], [], 0), ([], [item], 0), ([], [item], 2), ([], [item], None)):
        assert standards.certification_problem({"required": required, "optional": optional, "min": count})
    assert standards.certification_problem({"required": [item], "optional": [item], "min": 1})
    assert standards.certification_problem({"required": [item], "optional": [other], "min": 1}) is None
    with pytest.raises(ValueError, match="두 번"):
        standards.Certification.model_validate({"required": [item, item]})


# ---------- 추천 과목 ----------
def test_편성표대로_채우면_전공기초와_전공필수는_모두_필수다(catalog):
    items = course_plan.by_curriculum(BIG, 2026, catalog)
    rows = {r["code"]: r for r in catalog.unit_courses(BIG)}
    must = {rows[i["code"]]["category"] for i in items if i["must"]}
    assert must == {"basic", "required"} and len([i for i in items if i["must"]]) == 7
    assert sum(rows[i["code"]]["credits"] for i in items) == 39
    assert not any("(IPP)" in i["name"] for i in items)
    assert [(i["year"], i["term"]) for i in items] == sorted((i["year"], i["term"]) for i in items)
    for unit_id in catalog.selectable_units():  # 편성표가 없는 트랙도 오류 없이 빈 것을 준다
        course_plan.by_curriculum(unit_id, 2026, catalog)
    # 그 학번이 들어야 하는 학점만큼만 채운다
    fewer = {**catalog.graduation[2024], "conv1": [33, 33]}
    adjusted = catalog.with_standards({**catalog.graduation, 2027: fewer}, {}, {})
    credits = {
        c: sum(rows[i["code"]]["credits"] for i in course_plan.by_curriculum(BIG, c, adjusted)) for c in (2026, 2027)
    }
    assert credits == {2026: 39, 2027: 33}


def test_놓은_학기에_열리지_않은_과목을_알려준다():
    opened = {1: {"A1", "자료구조"}, 2: {"B2", "알고리즘"}}

    def tag(code, name, term, opened=opened):
        return course_plan.tag({"code": code, "name": name, "term": term}, opened)

    assert tag("A1", "자료구조", 1) is None
    assert tag("A1", "자료구조", 2) == "학기 바뀜"
    assert tag("C3", "없는 과목", 1) == "폐강"
    assert tag(None, "알고리즘", 2) is None  # 코드가 없으면 이름으로 찾는다
    assert tag("C3", "없는 과목", 1, {2: {"B2"}}) is None  # 그 학기의 강의를 모른다
    assert tag("A1", "자료구조", 2, {2: {"B2"}}) is None


def test_아직_열릴_때가_되지_않은_과목은_폐강이라고_하지_않는다(catalog):
    """기계시스템디자인트랙의 새 교육과정은 25학번부터라, 3학년 과목은 2027년에 처음 열린다."""
    machine = catalog.for_cohort(2025)
    rows = {r["name"]: r for r in machine.unit_courses("eng-4931")}
    kept = [r for r in rows.values() if "cohort_from" not in r]
    opened = {half: {r["name"].replace(" ", "") for r in kept} for half in (1, 2)}

    def tags(years, opened=opened):
        return {c["name"]: c["tags"] for c in course_plan.courses("eng-4931", machine, opened, years)}

    assert tags({1: 2026, 2: 2026})["CAD응용"] == [None, None]
    # 3학년 과목은 첫 학번이 3학년이 된 해부터, 4학년 과목은 그다음 해부터 본다
    third = {half: {*names, "유체역학"} for half, names in opened.items()}
    assert tags({1: 2027, 2: 2027}, third)["CAD응용"] == ["폐강", "폐강"]
    assert tags({1: 2027, 2: 2026}, third)["CAD응용"] == ["폐강", None]
    assert tags({1: 2027, 2: 2027}, third)["기계시스템디자인캡스톤디자인"] == [None, None]
    # 편성대로 채울 때도 아직 열리지 않은 전공선택을 건너뛰지 않는다
    filled = course_plan.by_curriculum("eng-4931", 2025, machine, opened, {1: 2026, 2: 2026})
    assert filled == course_plan.by_curriculum("eng-4931", 2025, machine)


def test_새로_생긴_학과의_위_학년_과목은_폐강이라고_하지_않는다(catalog):
    """미래모빌리티학과는 아직 4학년이 없다. 3학년까지만 열렸으면 4학년 과목에는 표시를 달지 않는다."""
    rows = catalog.unit_courses("crecon-2798")

    def closed_years(names):
        listed = course_plan.courses("crecon-2798", catalog, {1: names, 2: names}, {1: 2026, 2: 2026})
        return {c["year"] for c in listed if c["tags"] == ["폐강", "폐강"]}

    lower = {norm(r["name"]) for r in rows if r["year"] < 4}
    one = norm(next(r["name"] for r in rows if r["year"] == 4))
    assert closed_years(lower) == set()
    assert closed_years(lower | {one}) == {4}  # 4학년이 있으면 나머지 4학년 과목은 폐강이다


def test_수강_수요의_열리지_않은_과목에_아직_열릴_때가_아닌_것은_없다(catalog):
    def names(term):
        return {r["name"] for r in demand.not_opened([], {"eng-4931"}, term, {}, catalog)}

    assert "CAD응용" not in names("2026-1") and "CAD응용" in names("2027-1")
    assert "CAD2" in names("2026-1")


def courses_of(plan):
    return {i["name"]: (t["year"], t["term"]) for t in plan["terms"] for i in t["items"] if i["lane"] == "교과"}


def test_관리자가_놓은_과목이_그_학번의_로드맵에_먼저_들어간다(db):
    student = load()["2771003"].model_copy(update={"admission_unit_id": "au-eng-컴퓨터공학부"})
    program = Program(track1=BIG, track2=WEB, status="planned")
    before = courses_of(draft.plan(student, get_catalog(), program))
    wanted = [
        {"code": "V020020", "name": "정보보안", "year": 4, "term": 1, "must": True},
        {"code": "V020018", "name": "설계패턴", "year": 3, "term": 2, "must": False},
    ]
    assert not {"정보보안", "설계패턴"} & set(before)
    put("curriculum", f"{BIG}:2026", wanted)
    assert courses_of(draft.plan(student, saved.current_catalog(), program)) == before  # 다른 학번의 것이다
    put("curriculum", f"{BIG}:2027", wanted)
    after = courses_of(draft.plan(student, saved.current_catalog(), program))
    assert after["정보보안"] == (4, 1) and after["설계패턴"] == (3, 2)
    # 과목만 바뀌고 졸업하는 때와 과목의 수는 그대로다
    old, new = (draft.plan(student, c, program) for c in (get_catalog(), saved.current_catalog()))
    assert old["graduation"] == new["graduation"] and len(after) == len(before)


def test_꼭_들어야_하는_과목은_전공_학점이_차도_넣고_그만큼_선택을_덜_넣는다(db):
    student = load()["2771003"].model_copy(update={"admission_unit_id": "au-eng-컴퓨터공학부"})
    program = Program(track1=BIG, track2=WEB, status="planned")
    items = course_plan.by_curriculum(BIG, 2027, get_catalog())
    put("curriculum", f"{BIG}:2027", items)
    plan = draft.plan(student, saved.current_catalog(), program)
    first = [i for t in plan["terms"] for i in t["items"] if i["lane"] == "교과" and i.get("slot") == 1]
    assert {i["name"] for i in items} == {i["name"] for i in first}
    assert sum(i["credits"] for i in first) == 39
    placed = courses_of(plan)
    assert all(placed[i["name"]][1] == i["term"] and placed[i["name"]][0] >= i["year"] for i in items)


def with_must(student, unit_id):
    """그 학번에 편성표대로 채운 추천을 적용한 기준 데이터."""
    catalog = get_catalog()
    items = course_plan.by_curriculum(unit_id, student.cohort, catalog)
    return catalog.with_standards(catalog.graduation, {}, {(unit_id, student.cohort): items})


def test_꼭_들어야_하는_과목_때문에_졸업이_늦어지지_않는다():
    senior = load()["2171001"]  # 4학년 2학기에 5학점이 남았다. 빅데이터트랙의 필수 가운데 안 들은 것이 있다
    before, after = (draft.plan(senior, c) for c in (get_catalog(), with_must(senior, BIG)))
    assert before["graduation"] == after["graduation"] and not after["graduation"]["delayed"]
    assert [t["credits"] for t in after["terms"]] == [5]
    # 학점을 다 채운 학생에게는 더 넣지 않고, 넣지 못한 학점이 있다고도 하지 않는다
    last = [("빅데이터 캡스톤디자인", 3, "전필", 2), ("가상 일반선택", 2, "일선", None)]
    now = [
        TakenCourse(
            code=None, name=n, credits=c, category=k, slot=s, taken_year=2027, taken_term=1, state="in_progress"
        )
        for n, c, k, s in last
    ]
    done = senior.model_copy(update={"courses": senior.courses + now})
    assert check(done, get_catalog())["remaining_credits"] == 0
    plan = draft.plan(done, with_must(done, BIG))
    assert plan["terms"] == [] and plan["graduation"] == draft.plan(done, get_catalog())["graduation"]


def test_지난_학기의_필수_과목은_자유선택이_남아_있을_때만_넣는다(catalog):
    senior = load()["2171001"]  # 남은 5학점: 전공필수 3학점과 자유선택 2학점
    taken = {c.code for c in senior.courses}
    row = next(r for r in catalog.unit_courses(BIG) if r["category"] == "elective" and r["code"] not in taken)
    must = {"code": row["code"], "name": row["name"], "year": 1, "term": 1, "must": True}
    adjusted = catalog.with_standards(catalog.graduation, {}, {(BIG, 2021): [must]})
    assert row["name"] in courses_of(draft.plan(senior, adjusted))
    free = TakenCourse(code=None, name="가상 일반선택", credits=2, category="일선", taken_year=2026, taken_term=2)
    full = senior.model_copy(update={"courses": [*senior.courses, free]})
    assert courses_of(draft.plan(full, adjusted)) == courses_of(draft.plan(full, catalog))


def test_전공_학점을_넘긴_필수_과목은_놓은_학기에_넣고_자유선택을_줄인다(catalog):
    student = load()["2771003"].model_copy(update={"admission_unit_id": "au-eng-컴퓨터공학부"})
    program = Program(track1=BIG, track2=WEB, status="planned")
    full = [{**i, "must": True} for i in course_plan.by_curriculum(BIG, 2027, catalog)]  # 39학점을 다 채운다
    more = [
        {"code": "V020018", "name": "설계패턴", "year": 3, "term": 2, "must": True},
        {"code": "V020020", "name": "정보보안", "year": 4, "term": 1, "must": True},
    ]
    plans = [
        draft.plan(student, catalog.with_standards(catalog.graduation, {}, {(BIG, 2027): items}), program)
        for items in (full, full + more)
    ]
    assert plans[0]["graduation"] == plans[1]["graduation"]
    placed = courses_of(plans[1])
    assert placed["설계패턴"] == (3, 2) and placed["정보보안"] == (4, 1)

    def credits(plan, name=None):
        return sum(i["credits"] for t in plan["terms"] for i in t["items"] if name in (None, i["name"]))

    assert [credits(plan) for plan in plans] == [130, 130]
    assert credits(plans[0], "자유선택") - credits(plans[1], "자유선택") == 6


def test_추천_과목에서_무엇이_바뀌었는지_적는다():
    def item(name, year, term, must=False):
        return {"code": name, "name": name, "year": year, "term": term, "must": must}

    old = [item("가", 2, 1), item("나", 2, 2), item("다", 3, 1), item("라", 3, 1)]
    new = [item("가", 2, 1), item("나", 3, 2, True), item("다", 3, 1, True), item("마", 4, 1)]
    assert standards.plan_changes(old, new) == [
        {"name": "나", "note": "2-2 → 3-2"},
        {"name": "나", "note": "추천 → 필수"},
        {"name": "다", "note": "추천 → 필수"},
        {"name": "마", "note": "4-1에 넣음"},
        {"name": "라", "note": "뺌"},
    ]


# ---------- 저장과 이력 ----------
def test_고친_적이_없으면_파일의_값과_초안을_준다(db):
    assert saved.get("graduation", "2024").draft is None
    assert saved._drafts()["graduation"] == {}  # 공통 요건은 모두 적용 중이다
    assert sorted(saved.every("graduation")) == ["2017", "2019", "2024"]
    assert len(saved.every("certification")) == len(get_catalog().selectable_units())
    assert saved.every("curriculum") == {} and saved.history("graduation") == []


def restore(cohort, log_id):
    return saved.restore("graduation", cohort, log_id, "학사운영팀", saved.get("graduation", cohort).version)


def test_이력에_남은_때로_되돌린다(db):
    first = saved.get("graduation", "2024").active
    second, third = {**first, "points": 900}, {**first, "points": 1000}
    put("graduation", "2024", second)
    put("graduation", "2024", third)
    put("graduation", "2024", third)  # 바뀐 것이 없으면 이력을 남기지 않는다
    rows = saved.history("graduation")
    assert [(r["changes"], r["current"]) for r in rows] == [
        ([{"name": "비교과", "note": "900포인트 → 1000포인트"}], True),
        ([{"name": "비교과", "note": "800포인트 → 900포인트"}], False),
        ([], False),  # 파일에 있던 처음 값
    ]
    assert restore("2024", rows[1]["id"])
    assert saved.get("graduation", "2024").active == second
    assert restore("2024", 0)
    assert saved.get("graduation", "2024").active == first
    assert not restore("2019", rows[1]["id"])  # 다른 학번의 이력이다
    assert not restore("2016", 0)  # 처음 값이 없는 학번이다


def test_되돌려도_작성_중인_값은_그대로다(db):
    first = saved.get("graduation", "2024").active
    second, writing = {**first, "points": 900}, {**first, "points": 1000}
    put("graduation", "2024", second)
    saved.save_draft("graduation", "2024", writing, 1)
    restore("2024", 0)
    assert saved.get("graduation", "2024") == saved.State(first, writing, 3)
    put("graduation", "2024", writing)
    saved.save_draft("graduation", "2024", first, 4)
    restore("2024", 0)  # 임시 저장한 값과 같은 때로 되돌리면 임시 저장한 것이 없어진다
    assert saved.get("graduation", "2024").draft is None


def test_읽은_뒤에_다른_관리자가_저장했으면_덮어쓰지_않는다(db):
    first = saved.get("graduation", "2024")
    saved.apply("graduation", "2024", {**first.active, "points": 900}, "학사운영팀", first.version)
    late = {**first.active, "total": 133}
    for write in (
        lambda: saved.apply("graduation", "2024", late, "학사운영팀", first.version),
        lambda: saved.save_draft("graduation", "2024", late, first.version),
        lambda: saved.discard("graduation", "2024", first.version),
        lambda: saved.restore("graduation", "2024", 0, "학사운영팀", first.version),
    ):
        with pytest.raises(saved.Changed):
            write()
    now = saved.get("graduation", "2024")
    assert (now.active["points"], now.active["total"], now.draft) == (900, 130, None)
    assert len(saved.history("graduation")) == 2  # 막힌 것은 이력에도 남지 않는다


def test_작성_중인_값이_적용_중인_값과_같아지면_작성_중이_아니다(db):
    active = saved.get("graduation", "2024").active
    saved.save_draft("graduation", "2024", {**active, "points": 900}, 0)
    assert saved.get("graduation", "2024").draft["points"] == 900
    saved.save_draft("graduation", "2024", active, 1)
    assert saved.get("graduation", "2024").draft is None


def test_다른_백엔드가_바꾼_것도_잠시_뒤에_쓴다(db, monkeypatch):
    data = {**saved.get("graduation", "2024").active, "points": 900}
    assert saved.current_catalog().rules_for(2024)["common"]["points"] == 800
    monkeypatch.setattr(saved, "forget", lambda: None)  # 다른 백엔드에서 적용했다면 이쪽은 모른다
    put("graduation", "2024", data)
    assert saved.current_catalog().rules_for(2024)["common"]["points"] == 800
    monkeypatch.setattr(saved, "HOLD", 0.0)
    assert saved.current_catalog().rules_for(2024)["common"]["points"] == 900
    # 다른 기준을 나중에 저장해도, 앞에 저장한 것까지 모두 알아챈다
    put("graduation", "2019", {**saved.get("graduation", "2019").active, "points": 700})
    put("graduation", "2024", {**data, "points": 950})
    rules = saved.current_catalog()
    assert [rules.rules_for(c)["common"]["points"] for c in (2019, 2024)] == [700, 950]
    put("graduation", "2024", {**data, "points": 960})  # 있던 것을 다시 고친 것도 알아챈다
    assert saved.current_catalog().rules_for(2024)["common"]["points"] == 960


def test_추천_과목은_처음_채울_때는_수만_적고_순서만_바꿔도_알려_준다():
    a, b, c = (
        {"code": code, "name": code, "year": 2, "term": term, "must": False}
        for code, term in (("A", 1), ("B", 1), ("C", 2))
    )
    assert standards.plan_changes([], [a, b, c]) == [{"name": "추천 과목", "note": "3과목 넣음"}]
    assert standards.plan_changes([a, b], []) == [{"name": "추천 과목", "note": "모두 뺌"}]
    assert standards.plan_changes([a, b, c], [a, b, c]) == []
    assert standards.plan_changes([a, b, c], [b, a, c]) == [{"name": "2-1", "note": "순서 바꿈"}]
    # 다른 학기로 옮긴 과목 때문에 남은 과목의 순서가 바뀐 것으로 보지 않는다
    moved = {**a, "term": 2}
    assert standards.plan_changes([a, b, c], [b, moved, c]) == [{"name": "A", "note": "2-1 → 2-2"}]


def test_관리자가_위에_놓은_과목을_먼저_고른다(catalog):
    items = [{"code": c, "name": c, "year": 2, "term": 1, "must": must} for c, must in (("A", False), ("B", True))]
    adjusted = catalog.with_standards(catalog.graduation, {}, {(BIG, 2026): items})
    advice = adjusted.plan_for(BIG, 2026)
    assert sorted(["A", "B"], key=lambda c: draft._advice_order(advice[c])) == ["B", "A"]  # 필수가 먼저다
    assert [advice["A"]["rank"], advice["B"]["rank"]] == [0, 1]


def test_편성대로_채울_때_열리지_않은_전공선택은_건너뛴다(catalog):
    everything = course_plan.by_curriculum(BIG, 2026, catalog)
    closed = next(i for i in everything if not i["must"] and i["term"] == 1)
    opened = {half: {standards.plan_key(i) for i in everything if i is not closed} for half in (1, 2)}
    filled = course_plan.by_curriculum(BIG, 2026, catalog, opened)
    assert closed["name"] not in {i["name"] for i in filled}
    assert [i for i in filled if i["must"]] == [i for i in everything if i["must"]]
