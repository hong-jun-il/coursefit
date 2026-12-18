"""로드맵의 학기에 과목과 활동을 담는다 (담기 시트)."""

import pytest
from fastapi.testclient import TestClient

from app.catalog import get_catalog
from app.main import app
from app.store import store
from tests.test_api import finish_confirmed, step

HAS_CERTIFICATES = bool(get_catalog().certificates)


@pytest.fixture
def client():
    store.reset()
    return TestClient(app)


def terms(client, h):
    return {
        (t["year"], t["term"]): t for y in client.get("/api/roadmap", headers=h).json()["years"] for t in y["terms"]
    }


def options(client, h, **params):
    r = client.get("/api/roadmap/add-options", headers=h, params={"year": 4, "term": 1, **params})
    assert r.status_code == 200, r.text
    return r.json()


def add(client, h, **body):
    return client.post("/api/roadmap/items", headers=h, json={"year": 4, "term": 1, **body})


def clear_courses(client, h):
    """초안이 담아 둔 과목을 모두 뺀다. 빼면 순번이 당겨지므로 하나 뺄 때마다 다시 읽는다."""
    while True:
        found = next(
            (
                (at, i)
                for at, t in terms(client, h).items()
                for i in t["items"]
                if i["kind"] == "plan" and i["removable"] and i["credits"] is not None
            ),
            None,
        )
        if not found:
            return
        (year, term), item = found
        body = {"year": year, "term": term, "index": item["plan_index"], "name": item["name"]}
        assert client.post("/api/roadmap/items/remove", headers=h, json=body).status_code == 200


def short_of(label: str, category: str) -> float:
    """ "전공기초 3학점 · 전공필수 12학점 남음"에서 한 종류의 학점."""
    part = next(p for p in label.removesuffix(" 남음").split(" · ") if p.startswith(category))
    return float(part.split()[-1].removesuffix("학점"))


def test_교과_탭은_부족한_과목과_이_학기_과목을_보여준다(client):
    h = finish_confirmed(client, "2471002")  # 3학년 2학기 수강 중, 모바일소프트웨어 × 빅데이터
    # 초안이 남은 전공기초·전공필수를 모두 담아 두어 부족한 과목이 없다
    assert options(client, h)["lacking"] is None
    clear_courses(client, h)
    view = options(client, h)
    lacking = view["lacking"]
    assert lacking["label"].endswith("남음") and "전공필수" in lacking["label"]
    # 꼬리표는 "2트랙 · 전기"처럼 줄여 쓴다
    assert all(i["tag"].endswith((" · 전기", " · 전필")) and i["state"] == "open" for i in lacking["items"])
    assert all(i["tag"].endswith(i["major"]) for i in lacking["items"] + view["offered"])
    assert view["offered"] and view["results"] is None
    names = [i["name"] for i in lacking["items"]] + [i["name"] for i in view["offered"]]
    assert len(names) == len(set(names))  # 두 목록에 같은 과목이 겹치지 않는다


def test_남은_학점에서_담은_과목을_뺀다(client):
    h = finish_confirmed(client, "2471002")
    clear_courses(client, h)
    before = options(client, h)["lacking"]
    pick = next(i for i in before["items"] if i["tag"].endswith("전필"))
    body = {"lane": "교과", "name": pick["name"], "code": pick["code"], "unit_id": pick["unit_id"]}
    assert add(client, h, **body).status_code == 200
    after = options(client, h)["lacking"]
    left = short_of(before["label"], "전공필수") - pick["credits"]
    if left > 0:
        assert short_of(after["label"], "전공필수") == left
        # 담은 과목은 목록에 담음으로 남는다
        assert {i["name"]: i["state"] for i in after["items"]}[pick["name"]] == "added"
    else:
        # 다 담으면 그 종류는 남음 문구와 목록에서 빠진다
        assert after is None or "전공필수" not in after["label"]


def test_부족한_과목은_그_학기에_열리는_것만_보여준다(client):
    h = finish_confirmed(client, "2471002")  # 4학년 1학기 = 달력 1학기, 4학년 2학기 = 달력 2학기
    clear_courses(client, h)
    catalog = get_catalog()
    for term in (1, 2):
        lacking = options(client, h, term=term)["lacking"]
        assert lacking and lacking["items"]
        for item in lacking["items"]:
            rows = [r for r in catalog.curriculum[item["unit_id"]] if r["name"] == item["name"]]
            assert term in {r["semester"] for r in rows}, item["name"]


def test_IPP_과목은_먼저_권하지_않고_직접_담을_수만_있다(client):
    """편성표에는 전공필수지만 IPP에 참여하는 학생에게만 그렇게 인정된다."""
    h = finish_confirmed(client, "2471002")
    drafted = [i["name"] for t in terms(client, h).values() for i in t["items"]]
    assert not [n for n in drafted if "(IPP)" in n]
    clear_courses(client, h)
    tab = options(client, h, term=1)
    assert not [i for i in tab["lacking"]["items"] if "(IPP)" in i["name"]]
    assert "SW설계 및 테스트(IPP)" in [i["name"] for i in tab["offered"]]
    item = {"year": 4, "term": 1, "lane": "교과", "name": "SW설계 및 테스트(IPP)"}
    assert client.post("/api/roadmap/items", headers=h, json=item).status_code == 200


def test_과목을_담고_두_번은_담지_못한다(client):
    h = finish_confirmed(client, "2471002")
    later = {"year": 4, "term": 2}  # 초안이 15학점을 넣어 둔 학기
    view = client.get("/api/roadmap/add-options", headers=h, params=later).json()
    pick = next(i for i in view["offered"] if i["state"] == "open")
    before = terms(client, h)[(4, 2)]
    body = {**later, "lane": "교과", "name": pick["name"], "code": pick["code"], "unit_id": pick["unit_id"]}
    assert client.post("/api/roadmap/items", headers=h, json=body).status_code == 200
    after = terms(client, h)[(4, 2)]
    assert after["credits"] == before["credits"] + pick["credits"]
    assert (pick["name"], pick["tag"].split()[0]) in [(i["name"], i["tag"]) for i in after["items"]]
    assert client.post("/api/roadmap/items", headers=h, json=body).status_code == 409
    again = client.get("/api/roadmap/add-options", headers=h, params=later).json()
    assert {i["name"]: i["state"] for i in again["offered"]}[pick["name"]] == "added"
    # 다른 학기에서 보면 어느 학기에 담았는지 알려준다
    other = {i["name"]: i for i in options(client, h)["offered"] + options(client, h, q=pick["name"])["results"]}
    assert other[pick["name"]]["state"] == "elsewhere"
    assert other[pick["name"]]["planned_term"] == {"year": 4, "term": 2}


def test_학기_최대_학점을_넘겨_담지_못한다(client):
    h = finish_confirmed(client, "2471002")
    full = terms(client, h)[(4, 1)]
    assert full["credits"] == full["max_credits"]  # 초안이 꽉 채운 학기
    pick = next(i for i in options(client, h)["offered"] if i["state"] == "open")
    r = add(client, h, lane="교과", name=pick["name"], code=pick["code"], unit_id=pick["unit_id"])
    assert r.status_code == 409 and "학점까지" in r.json()["detail"]
    # 학점이 없는 활동은 꽉 찬 학기에도 담을 수 있다
    assert add(client, h, lane="교외", name="하계 인턴십", activity="인턴십").status_code == 200


def test_들은_과목과_편성표에_없는_과목은_담지_못한다(client):
    h = finish_confirmed(client, "2471002")
    taken = terms(client, h)[(1, 1)]["items"][0]["name"]
    assert add(client, h, lane="교과", name="없는 과목 이름").status_code == 409
    found = options(client, h, q=taken)["results"]
    if found:  # 교양은 편성표에 없어서 찾지 못할 수 있다
        assert found[0]["state"] == "taken"
        r = add(client, h, lane="교과", name=found[0]["name"], code=found[0]["code"], unit_id=found[0]["unit_id"])
        assert r.status_code == 409


def test_지난_학기에는_담지_못하고_수강_중인_학기에는_활동만_담는다(client):
    h = finish_confirmed(client, "2471002")
    past = client.post("/api/roadmap/items", headers=h, json={"year": 1, "term": 1, "lane": "자격증", "name": "가"})
    assert past.status_code == 409
    now = {"year": 3, "term": 2}
    pick = next(i for i in options(client, h)["offered"] if i["state"] == "open")
    course = {"lane": "교과", "name": pick["name"], "code": pick["code"], "unit_id": pick["unit_id"]}
    assert client.post("/api/roadmap/items", headers=h, json={**now, **course}).status_code == 409
    club = {**now, "lane": "교외", "name": "앱 개발 동아리", "activity": "동아리"}
    assert client.post("/api/roadmap/items", headers=h, json=club).status_code == 200
    current = terms(client, h)[(3, 2)]
    assert current["state"] == "current"
    assert ("앱 개발 동아리", "교외") in [(i["name"], i["tag"]) for i in current["items"]]


def test_자격증과_교외_활동과_비교과를_이름으로_담는다(client):
    h = finish_confirmed(client, "2471002")
    assert add(client, h, lane="자격증", name="내가 적은 자격증").status_code == 200
    assert add(client, h, lane="자격증", name="내가 적은 자격증").status_code == 409
    # 자격증은 다른 학기에도 다시 담지 않는다
    again = {"year": 4, "term": 2, "lane": "자격증", "name": "내가 적은 자격증"}
    assert client.post("/api/roadmap/items", headers=h, json=again).status_code == 409
    assert add(client, h, lane="교외", name="하계 인턴십").status_code == 409  # 어떤 활동인지 골라야 한다
    assert add(client, h, lane="교외", name="하계 인턴십", activity="인턴십").status_code == 200
    assert add(client, h, lane="비교과", name="취업 캠프").status_code == 200
    term = terms(client, h)[(4, 1)]
    tags = {i["name"]: i["tag"] for i in term["items"]}
    assert (tags["내가 적은 자격증"], tags["하계 인턴십"], tags["취업 캠프"]) == ("자격증", "교외", "비교과")
    # 이름으로 담은 것은 학점에 들어가지 않고, 뺄 수 있다
    item = next(i for i in term["items"] if i["name"] == "하계 인턴십")
    assert item["credits"] is None and item["removable"]
    body = {"year": 4, "term": 1, "index": item["plan_index"], "name": "하계 인턴십"}
    assert client.post("/api/roadmap/items/remove", headers=h, json=body).status_code == 200
    assert "하계 인턴십" not in [i["name"] for i in terms(client, h)[(4, 1)]["items"]]


@pytest.mark.skipif(not HAS_CERTIFICATES, reason="자격증 목록 파일이 없다")
def test_자격증을_목록에서_찾는다(client):
    h = finish_confirmed(client, "2471002")
    assert options(client, h, tab="certificate")["results"] == []  # 검색어가 없으면 보여주지 않는다
    found = options(client, h, tab="certificate", q="정보처리")["results"]
    by_name = {c["name"]: c for c in found}
    assert by_name["정보처리기사"] == {"name": "정보처리기사", "label": "국가기술자격 · 기사", "state": "open"}
    assert by_name["정보처리산업기사"]["label"] == "국가기술자격 · 산업기사"
    assert add(client, h, lane="자격증", name="정보처리기사").status_code == 200
    after = {c["name"]: c["state"] for c in options(client, h, tab="certificate", q="정보처리")["results"]}
    assert after["정보처리기사"] == "added" and after["정보처리산업기사"] == "open"


def test_비교과는_수집해_둔_프로그램에서_찾고_이번_학기_것은_프로그램으로_담는다(client):
    h = finish_confirmed(client, "2471002")
    store.sync_programs(
        [
            {
                "id": 501,
                "title": "코딩 역량 캠프",
                "url": "https://example.test/501",
                "points": 20,
                "run_start": "2026-12-10T10:00:00+09:00",  # 이 학생의 3학년 2학기
                "run_end": "2026-12-11T10:00:00+09:00",
            }
        ]
    )
    found = options(client, h, tab="program", q="역량")["results"]
    assert [(p["program_id"], p["state"]) for p in found] == [(501, "open")]
    now = {"year": 3, "term": 2, "lane": "비교과", "name": "코딩 역량 캠프", "program_id": 501}
    assert client.post("/api/roadmap/items", headers=h, json=now).status_code == 200
    assert store.saved_programs("2471002") == {501}
    item = next(i for i in terms(client, h)[(3, 2)]["items"] if i["name"] == "코딩 역량 캠프")
    assert (item["kind"], item["points"]) == ("program", 20)
    # 다른 학기에 담으면 이름만 계획으로 들어간다
    later = add(client, h, lane="비교과", name="코딩 역량 캠프", program_id=501)
    assert later.status_code == 200
    planned = next(i for i in terms(client, h)[(4, 1)]["items"] if i["name"] == "코딩 역량 캠프")
    assert planned["kind"] == "plan" and planned["points"] is None


def test_로드맵이_없거나_요청이_틀리면_알린다(client):
    assert client.get("/api/roadmap/add-options", params={"year": 4, "term": 1}).status_code == 401
    h = finish_confirmed(client, "2471002")
    assert client.get("/api/roadmap/add-options", headers=h, params={"year": 9, "term": 1}).status_code == 422
    assert add(client, h, lane="동아리", name="가").status_code == 422
    assert add(client, h, lane="자격증", name="").status_code == 422


def test_추가한_학기는_담은_것과_함께_지운다(client):
    h = finish_confirmed(client, "2471002")
    assert max(terms(client, h)) == (4, 2)  # 초안은 4학년 2학기에서 끝난다
    assert not any(t["deletable"] for t in terms(client, h).values())  # 정규 학기는 지울 수 없다
    r = client.post("/api/roadmap/terms", headers=h)
    assert r.status_code == 200 and r.json() == {"year": 5, "term": 1}
    added = terms(client, h)[(5, 1)]
    assert (added["state"], added["items"], added["deletable"]) == ("planned", [], True)
    # 담은 것이 있어도 지울 수 있다
    body = {"year": 5, "term": 1, "lane": "교외", "name": "졸업 작품 전시", "activity": "기타"}
    assert client.post("/api/roadmap/items", headers=h, json=body).status_code == 200
    assert terms(client, h)[(5, 1)]["deletable"] is True
    assert client.post("/api/roadmap/terms/remove", headers=h, json={"year": 5, "term": 1}).status_code == 200
    assert max(terms(client, h)) == (4, 2)
    # 정규 학기는 지울 수 없다
    assert client.post("/api/roadmap/terms/remove", headers=h, json={"year": 4, "term": 2}).status_code == 409


def test_가운데_학기를_지우면_뒤_학기를_당긴다(client):
    h = finish_confirmed(client, "2471002")
    for _ in range(3):
        client.post("/api/roadmap/terms", headers=h)  # 5-1, 5-2, 6-1
    body = {"year": 5, "term": 2, "lane": "교외", "name": "하계 인턴십", "activity": "인턴십"}
    assert client.post("/api/roadmap/items", headers=h, json=body).status_code == 200
    # 모든 추가 학기에 삭제 버튼이 있다
    assert [terms(client, h)[k]["deletable"] for k in ((5, 1), (5, 2), (6, 1))] == [True, True, True]
    assert client.post("/api/roadmap/terms/remove", headers=h, json={"year": 5, "term": 1}).status_code == 200
    view = terms(client, h)
    assert max(view) == (5, 2)
    # 5학년 2학기에 담았던 것이 5학년 1학기로 당겨졌다
    assert [i["name"] for i in view[(5, 1)]["items"]] == ["하계 인턴십"]
    assert view[(5, 2)]["items"] == []


def test_학기는_8학년까지만_추가할_수_있다(client):
    h = finish_confirmed(client, "2471002")
    for _ in range(8):
        assert client.post("/api/roadmap/terms", headers=h).status_code == 200
    assert max(terms(client, h)) == (8, 2)
    assert client.post("/api/roadmap/terms", headers=h).status_code == 409


def test_직전_학기_평점이_4점을_넘으면_21학점까지_담는다(client):
    from tests import students

    # 3학년 2학기 수강 중인 학생의 직전 학기(15학점, F 없음) 성적을 모두 A0로 바꾼다
    base = students.load()["2471002"]
    graded = [
        c.model_copy(update={"grade": "A0"}) if (c.taken_year, c.taken_term) == (2026, 1) and c.grade != "P" else c
        for c in base.courses
    ]
    student = base.model_copy(update={"courses": graded})
    store.upsert_student(student)
    h = {"X-Student-Id": students.deps.sessions.create(student)}
    assert client.post("/api/onboarding/consent", headers=h).status_code == 200
    step(client, h, "summary")
    step(client, h, "draft")
    view = terms(client, h)
    # 성적이 나온 마지막 학기의 바로 다음 학기(지금 학기)만 21학점이고, 그 뒤는 직전 성적이 아직 없다
    assert view[(3, 2)]["max_credits"] == 21
    assert view[(4, 1)]["max_credits"] == 18 and view[(4, 2)]["max_credits"] == 18


def test_과목을_담은_추가_학기가_있으면_그_학기에_졸업심사_서류를_낸다(client):
    h = finish_confirmed(client, "2471002")
    submit = lambda: client.get("/api/home", headers=h).json()["requirements"]["certs"]["submit_term"]  # noqa: E731
    assert client.post("/api/roadmap/terms", headers=h).json() == {"year": 5, "term": 1}
    assert submit() == {"year": 4, "term": 2, "current": False}  # 빈 학기는 졸업 학기를 늦추지 않는다
    pick = next(i for i in options(client, h, year=5, term=1)["offered"] if i["state"] == "open")
    body = {
        "year": 5,
        "term": 1,
        "lane": "교과",
        "name": pick["name"],
        "code": pick["code"],
        "unit_id": pick["unit_id"],
    }
    assert client.post("/api/roadmap/items", headers=h, json=body).status_code == 200
    assert submit() == {"year": 5, "term": 1, "current": False}


def test_트랙_졸업_인증은_로드맵에_담은_것과_잇는다(client):
    h = finish_confirmed(client, "2471002")  # 모바일소프트웨어 × 빅데이터, 3학년 2학기

    def options(slot):
        tracks = client.get("/api/home", headers=h).json()["requirements"]["certs"]["tracks"]
        track = next(t for t in tracks if t["slot"] == slot)
        return {o["text"]: o["matches"] for o in track["options"]}

    # 초안이 넣어 둔 트랙 캡스톤디자인(전공필수)은 그 트랙에만 이어진다
    capstone = "캡스톤디자인 발표회 작품 출품"
    assert all("캡스톤" in m["name"] and m["state"] == "planned" for m in options(1)[capstone] + options(2)[capstone])
    assert {m["name"] for m in options(1)[capstone]}.isdisjoint({m["name"] for m in options(2)[capstone]})
    # 자격증과 공모전은 담으면 두 트랙 모두에 이어진다
    cert = {"year": 4, "term": 1, "lane": "자격증", "name": "정보처리기사"}
    contest = {"year": 4, "term": 2, "lane": "교외", "name": "교내 해커톤", "activity": "공모전"}
    assert client.post("/api/roadmap/items", headers=h, json=cert).status_code == 200
    assert client.post("/api/roadmap/items", headers=h, json=contest).status_code == 200
    for slot in (1, 2):
        assert options(slot)["전공 자격증 (정보처리기사 등)"] == [
            {"name": "정보처리기사", "year": 4, "term": 1, "state": "planned"}
        ]
        assert options(slot)["교내외 공모전 입상"] == [
            {"name": "교내 해커톤", "year": 4, "term": 2, "state": "planned"}
        ]
        assert options(slot)["졸업논문 발표"] == []


def test_이_학기_과목은_그_학년_편성만_보여준다(client):
    h = finish_confirmed(client, "2471002")
    catalog = get_catalog()
    offered = options(client, h, year=4, term=1)["offered"]
    assert offered
    for item in offered:
        rows = [r for r in catalog.curriculum[item["unit_id"]] if r["name"] == item["name"]]
        assert 4 in {r["year"] for r in rows}, item["name"]
