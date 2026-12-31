"""갈래마다 온보딩을 끝까지 진행해 본다."""

import pytest
from fastapi.testclient import TestClient

from app.api import deps
from app.main import app
from app.store import store
from tests.students import load, sign_in


@pytest.fixture
def client():
    store.reset()
    return TestClient(app)


def login(client, no):
    """가상 학생으로 들어와 수집·이용에 동의한다."""
    h = sign_in(no)
    r = client.post("/api/onboarding/consent", headers=h)
    assert r.status_code == 200, r.text
    return h, r.json()


def step(client, h, name, body=None):
    assert client.get(f"/api/onboarding/steps/{name}", headers=h).status_code == 200
    r = client.post(f"/api/onboarding/steps/{name}", headers=h, json=body or {})
    assert r.status_code == 200, r.text
    return r.json()


def take_test(client, h, values):
    for no in range(1, 13):
        r = client.post("/api/onboarding/test/answers", headers=h, json={"no": no, "value": values.get(no, 0)})
    return r.json()["result"]


def test_health는_얕고_ready는_DB를_본다(client):
    assert client.get("/health").json() == {"status": "ok"}
    r = client.get("/ready")
    assert r.status_code == 200 and r.json() == {"status": "ready"}


def test_세션_없이는_들어올_수_없다(client):
    sign_in("2171001")
    assert client.get("/api/me").status_code == 401
    assert client.get("/api/me", headers={"X-Student-Id": "2171001"}).status_code == 401  # 학번은 세션이 아니다
    assert client.get("/api/me", headers={"X-Student-Id": "no-such-session"}).status_code == 401


def test_동의_없이는_불러오지_않는다(client):
    h = sign_in("2171001")
    assert client.get("/api/onboarding/state", headers=h).status_code == 403
    assert client.post("/api/onboarding/consent", headers=h).json()["current"] == "summary"
    assert client.get("/api/onboarding/state", headers=h).status_code == 200


def test_트랙_확정_갈래(client):
    h, state = login(client, "2471002")
    assert state["branch"] == "confirmed" and state["current"] == "summary"
    state = step(client, h, "summary")
    # 트랙이 정해져 있으면 하고 싶은 일을 묻지 않는다. 답이 로드맵을 바꾸지 않기 때문이다
    assert [s["id"] for s in state["steps"]] == ["summary", "draft"]
    view = client.get("/api/onboarding/steps/draft", headers=h).json()
    assert view["plan"]["graduation"]["year"] == 2028
    assert step(client, h, "draft")["completed"]


def test_새내기가_하고_싶은_일로_트랙을_찾는다(client):
    h, _ = login(client, "2771003")  # 사회과학부
    assert step(client, h, "rules", {"way": "career"})["current"] == "career"
    assert client.post("/api/onboarding/steps/career", headers=h, json={"field": "없음"}).status_code == 422
    step(client, h, "career", {"field": "business"})
    jobs = client.get("/api/onboarding/steps/job", headers=h).json()
    assert jobs["field"] == "경영·마케팅" and "marketing" in [j["id"] for j in jobs["jobs"]]
    assert client.post("/api/onboarding/steps/job", headers=h, json={"job": "semicon"}).status_code == 422  # 다른 직군
    step(client, h, "job", {"job": "marketing"})

    view = client.get("/api/onboarding/steps/track1", headers=h).json()
    assert (view["mode"], view["job"]) == ("career", "마케팅·홍보")
    # 내 학부의 트랙은 1트랙으로, 다른 학부의 트랙은 2트랙으로 나눈다
    assert {c["division"] for c in view["candidates"]} == {"사회과학부"}
    assert view["candidates"][0]["name"] == "기업경영트랙" and "마케팅 관리자" in view["candidates"][0]["careers"]
    assert "패션마케팅트랙" in [c["name"] for c in view["others"]]
    assert len(view["candidates"]) + len(view["rest"]) == 11  # 1트랙으로 고를 수 있는 트랙 전부
    state = step(client, h, "track1", {"unit_id": "sclscn-5330"})
    assert [s["id"] for s in state["steps"]] == ["rules", "career", "job", "track1", "track2"]  # 방향은 묻지 않는다

    seconds = client.get("/api/onboarding/steps/track2", headers=h).json()["career"]
    ids = [u["id"] for u in seconds]
    assert "sclscn-5330" not in ids and len(ids) == len(set(ids))
    assert ids.index("design-5105") < ids.index("sclscn-5315")  # 마케팅으로 이어지는 트랙이 추천 트랙보다 먼저다
    assert step(client, h, "track2", {"unit_ids": ids[:2]})["completed"]


def test_하고_싶은_일을_바꾸면_뒤의_답을_다시_고르고_모르면_테스트로_간다(client):
    h, _ = login(client, "2771003")
    step(client, h, "rules", {"way": "career"})
    step(client, h, "career", {"field": "business"})
    step(client, h, "job", {"job": "marketing"})
    step(client, h, "track1", {"unit_id": "sclscn-5330"})
    assert step(client, h, "career", {"field": "business"})["current"] == "track2"  # 같은 답이면 그대로다
    assert step(client, h, "career", {"field": "public"})["current"] == "job"
    state = step(client, h, "career", {"unknown": True})
    assert [s["id"] for s in state["steps"]] == ["rules", "career", "test", "track1", "direction", "track2"]
    assert state["current"] == "test"
    take_test(client, h, {5: 2, 11: 2, 2: 2, 8: 1})
    assert client.get("/api/onboarding/steps/track1", headers=h).json()["mode"] == "test"


def test_트랙_상세를_고르기_전에_본다(client):
    h, _ = login(client, "2771003")
    d = client.get("/api/tracks/sclscn-5330", headers=h).json()
    assert d["goals"] == ["기업경영 실무형 인재 양성"] and "마케팅 관리자" in d["careers"]
    assert [y["year"] for y in d["years"]] == [1, 2, 3, 4]
    first = d["years"][2]["terms"][0]  # 3학년 1학기: 전공필수가 먼저다
    assert [c["category"] for c in first][:2] == ["required", "required"]
    assert d["certification"]["min"] == 1 and len(d["pairs"]) == 3
    assert client.get("/api/tracks/crecon-2762", headers=h).status_code == 404  # 고를 수 없는 단위
    assert client.get("/api/tracks/없음", headers=h).status_code == 404
    mobile = client.get("/api/tracks/eng-4889", headers=h).json()
    assert not [c for y in mobile["years"] for t in y["terms"] for c in t if "(IPP)" in c["name"]]


def test_새내기_갈래(client):
    h, state = login(client, "2771003")
    assert state["branch"] == "freshman"
    assert step(client, h, "rules", {"way": "test"})["current"] == "test"
    result = take_test(client, h, {5: 2, 11: 2, 2: 2, 8: 1})
    assert [t["code"] for t in result["top"]] == ["E", "I"]
    view = client.get("/api/onboarding/steps/track1", headers=h).json()
    assert view["scope"] == "사회과학부 11개 트랙" and len(view["candidates"]) == 3
    step(client, h, "track1", {"unit_id": "sclscn-5330"})
    # 5a-4: 방향을 먼저 고른다. 예시는 가이드북 연계트랙에서 온다
    direction = client.get("/api/onboarding/steps/direction", headers=h).json()
    assert [o["label"] for o in direction["options"]] == ["전공심화", "전공확대", "전공융합"]
    assert direction["options"][2]["examples"] == ["패션마케팅", "영미언어정보"]
    assert step(client, h, "direction", {"direction": "mix"})["current"] == "track2"
    # 5a-5: 그 방향의 후보를 담고, 여기서 탐색 로드맵을 만들며 끝난다
    t2 = client.get("/api/onboarding/steps/track2", headers=h).json()
    assert t2["mode"] == "list" and t2["direction"] == "mix"
    picks = [u["id"] for u in t2["groups"]["mix"][:2]]
    assert step(client, h, "track2", {"unit_ids": picks})["completed"]
    me = client.get("/api/me", headers=h).json()
    assert len(me["roadmaps"]) == 2 and me["student"]["program"]["track1"]["name"] == "기업경영트랙"
    assert me["consented"] is True  # MY의 동의 내역이 이 값을 쓴다


def test_둘러보기로_조합을_만든다(client):
    h, _ = login(client, "2771003")
    state = step(client, h, "rules", {"way": "browse"})
    assert [s["id"] for s in state["steps"]] == ["rules", "browse", "combos"]
    assert client.get("/api/onboarding/steps/browse", headers=h).json()["max"] == 3
    step(client, h, "browse", {"unit_ids": ["sclscn-5330", "sclscn-5338"]})
    combos = client.get("/api/onboarding/steps/combos", headers=h).json()["combos"]
    # 2트랙은 가이드북 추천 1순위를 먼저 붙인다
    assert [(c["label"], c["track2"]["name"], c["recommended"]) for c in combos] == [
        ("A안", "패션마케팅트랙", True),
        ("B안", "빅데이터트랙", True),
    ]
    body = {"combos": [{"track1": c["track1"]["id"], "track2": c["track2"]["id"]} for c in combos]}
    r = client.post("/api/onboarding/steps/combos", headers=h, json=body)
    assert r.status_code == 200 and r.json()["completed"]
    assert len(client.get("/api/me", headers=h).json()["roadmaps"]) == 2


def test_다른_탭에서_마지막_단계를_다시_보내도_로드맵이_그대로다(client):
    h, _ = login(client, "2771006")
    step(client, h, "rules", {"single": True})
    step(client, h, "draft")
    before = client.get("/api/me", headers=h).json()
    made = client.post("/api/roadmaps", headers=h, json={"name": "두 번째", "source": "blank"})
    assert made.status_code == 200, made.text
    kept = client.get("/api/me", headers=h).json()["roadmaps"]
    assert len(kept) == len(before["roadmaps"]) + 1

    # 다른 탭에 열려 있던 앞 단계와 마지막 단계에서 이어서 누른다
    for name, body in (("rules", {"single": False}), ("draft", {})):
        r = client.post(f"/api/onboarding/steps/{name}", headers=h, json=body)
        assert r.status_code == 200 and r.json()["completed"] and r.json()["current"] is None
    after = client.get("/api/me", headers=h).json()
    assert after["roadmaps"] == kept and after["student"] == before["student"]


def test_마지막_단계를_한꺼번에_보내도_한_번만_저장한다(client):
    h, _ = login(client, "2771006")
    step(client, h, "rules", {"single": True})
    student = load()["2771006"]
    first, second = store.get_onboarding(student), store.get_onboarding(student)  # 둘 다 마치기 전에 읽었다
    store.complete(student, first, [{"kind": "main", "plan": {"n": 1}}])
    store.complete(student, second, [{"kind": "main", "plan": {"n": 2}}])
    assert [r["plan"] for r in store.roadmaps(student.id)] == [{"n": 1}]
    assert second.completed_at == store.get_onboarding(student).completed_at


def test_1트랙은_소속_학부_안에서만(client):
    h, _ = login(client, "2771003")
    step(client, h, "rules", {"way": "browse"})
    r = client.post("/api/onboarding/steps/browse", headers=h, json={"unit_ids": ["eng-4889"]})
    assert r.status_code == 422


def test_이수내역_분석은_들은_과목을_학기별로_나눈다(client):
    # 기대값은 가상 학생의 기록(scripts/build_test_students.py)을 손으로 센 것이다
    h, _ = login(client, "2671004")
    view = client.get("/api/onboarding/steps/analysis", headers=h).json()
    assert view["student"]["name"] == "박지호"
    assert [(t["year"], t["term"], len(t["courses"]), t["credits"]) for t in view["terms"]] == [
        (1, 1, 6, 17),
        (1, 2, 5, 14),
    ]
    first, second = ([(c["name"], c["tag"], c["grade"]) for c in t["courses"]] for t in view["terms"])
    # 트랙 추천에 쓰는 전공 과목이 앞에 오고, 나머지는 기록의 순서대로 이어진다
    assert first[:2] == [("컴퓨터프로그래밍", "전공기초", "A+"), ("사고와 표현", None, "A0")]
    assert second[:3] == [
        ("웹프로그래밍기초", "전공기초", "A0"),
        ("프로그래밍랩", "전공선택", "A0"),
        ("영어커뮤니케이션 청취·회화", None, "A0"),
    ]
    assert sum(len(t["courses"]) for t in view["terms"]) == view["counts"]["courses"]


def test_이수내역_분석의_학기는_휴학해도_다닌_순서로_센다(client):
    # 2026년 1·2학기를 다니고 한 해를 쉰 뒤 2028년에 2학년으로 돌아온 학생. 달력으로 세면 3학년이 된다
    student = load()["2671004"].model_copy(update={"calendar_year": 2028})
    student.courses[4].category = "전필"
    store.upsert_student(student)
    h = {"X-Student-Id": deps.sessions.create(student)}
    client.post("/api/onboarding/consent", headers=h)
    view = client.get("/api/onboarding/steps/analysis", headers=h).json()
    assert [(t["year"], t["term"]) for t in view["terms"]] == [(1, 1), (1, 2)]
    assert view["terms"][0]["courses"][0]["tag"] == view["evidence"][0]["tag"] == "전공필수"


def test_1학년_수료_갈래(client):
    h, state = login(client, "2671004")
    assert state["branch"] == "first_year_done"
    step(client, h, "analysis")
    view = client.get("/api/onboarding/steps/track1", headers=h).json()
    assert view["mode"] == "grades" and view["candidates"][0]["name"] == "모바일소프트웨어트랙"
    step(client, h, "track1", {"unit_id": "eng-4889"})
    step(client, h, "track2", {"unit_ids": ["eng-4896"]})
    assert client.get("/api/onboarding/steps/track2", headers=h).json()["mode"] == "tabs"
    view = client.get("/api/onboarding/steps/draft", headers=h).json()
    plan = view["plan"]
    assert plan["terms"][0]["label"] == "2학년 1학기" and plan["terms"][-1]["label"] == "4학년 2학기"
    # 5b-4: 학년별 요약
    assert [(y["year"], y["tag"]) for y in view["yearly"]] == [(2, "트랙 기초"), (3, "트랙 심화"), (4, "졸업 요건")]
    # 1c-4: 학기마다 전공 과목을 나눠 보여준다
    terms = view["yearly"][0]["terms"]
    assert [t["term"] for t in terms] == [1, 2]
    assert "모바일&스마트시스템" in [name for t in terms for name in t["courses"]]
    # 이수 구분: 모바일소프트웨어트랙 편성표에서 모바일&스마트시스템은 전필, 객체지향언어1은 전선이다
    assert all(len(t["courses"]) == len(t["majors"]) for y in view["yearly"] for t in y["terms"])
    kinds = {name: kind for t in terms for name, kind in zip(t["courses"], t["majors"], strict=True)}
    assert kinds["모바일&스마트시스템"] == "전필" and kinds["객체지향언어1"] == "전선"
    assert step(client, h, "draft")["completed"]


def test_상상력인재학부는_전체_학부에서_고른다(client):
    h, state = login(client, "2771005")
    assert state["branch"] == "undeclared"
    step(client, h, "rules", {"way": "browse"})
    view = client.get("/api/onboarding/steps/browse", headers=h).json()
    assert view["whole_school"] and len({c["division"] for c in view["candidates"]}) > 5


def test_학과_전공_소속은_하나만_할_수_있다(client):
    h, state = login(client, "2771006")
    assert state["branch"] == "dept_major"
    state = step(client, h, "rules", {"single": True})
    assert [s["id"] for s in state["steps"]] == ["rules", "draft"]
    view = client.get("/api/onboarding/steps/draft", headers=h).json()
    assert view["check"]["program"]["label"] == "심화전공"
    assert view["check"]["tracks"][0]["subtotal"]["required"] == 78


def test_학과_전공_소속이_하나_더_고르면_방향부터(client):
    h, _ = login(client, "2771006")
    state = step(client, h, "rules", {"single": False})
    assert [s["id"] for s in state["steps"]] == ["rules", "direction", "track2", "draft"]


# ---------- 홈 ----------
def finish_confirmed(client, no):
    h, _ = login(client, no)
    step(client, h, "summary")
    step(client, h, "draft")
    return h


def test_홈은_온보딩을_마친_뒤에만_볼_수_있다(client):
    h, _ = login(client, "2471002")
    assert client.get("/api/home", headers=h).status_code == 409
    assert client.get("/api/home").status_code == 401


def test_홈_재학생은_졸업요건과_달성률을_본다(client):
    h = finish_confirmed(client, "2471002")
    home = client.get("/api/home", headers=h).json()
    req = home["requirements"]
    assert req["credits"]["required"] == 130 and req["points"] == {"earned": 520, "required": 800, "saved": 0}
    assert req["certs"] == {
        "done": 0,
        "total": 2,
        "missing": [1, 2],
        "submit_term": {"year": 4, "term": 2, "current": False},  # 3학년 2학기 학생은 4학년 2학기에 낸다
        "tracks": req["certs"]["tracks"],
    }
    mobile, bigdata = req["certs"]["tracks"]
    assert (mobile["slot"], mobile["name"], mobile["min"], mobile["passed"]) == (1, "모바일소프트웨어트랙", 1, False)
    assert "notes" not in mobile  # "GitHub 활동 권장"은 기준이 아니라서 버린다
    assert bigdata["min"] is None  # 빅데이터트랙 인증기준에는 몇 개를 채워야 하는지 적혀 있지 않다
    texts = [o["text"] for o in mobile["options"]]
    assert texts == [
        "졸업논문 발표",
        "전공 자격증 (정보처리기사 등)",
        "교내외 공모전 입상",
        "캡스톤디자인 발표회 작품 출품",
    ]
    kinds = [r["kind"] for r in home["breakdown"]]
    assert kinds == ["track", "track", "liberal", "free"]
    # 묶음별 학점을 기준까지만 세어 더하면 교과 합계와 같다
    counted = sum(min(r["earned"] + r["in_progress"], r["required"]) for r in home["breakdown"][:3])
    free = home["breakdown"][3]
    assert counted + free["earned"] + free["in_progress"] == req["credits"]["earned"]
    assert free["required"] == 130 - 78 - 31
    road = home["roadmap"]
    assert road["kind"] == "main" and [t["label"] for t in road["terms"][:8]][-1] == "4-2"
    states = [t["state"] for t in road["terms"][:8]]
    assert states == ["past"] * 5 + ["current"] + ["future"] * 2  # 3학년 2학기 재학
    assert all(t["percent"] == 100 for t in road["terms"][:5]) and road["terms"][5]["percent"] == 0
    assert road["planned"] > road["done"] > 0 and road["rate"] == round(road["done"] / road["planned"] * 100)
    assert road["terms"][6]["planned"] > 0  # 4학년은 저장된 로드맵에서 온다


def test_홈은_계획으로도_못_채우는_묶음을_알린다(client):
    h = finish_confirmed(client, "2471002")
    home = client.get("/api/home", headers=h).json()
    # 초안은 부족한 학점을 모두 계획에 넣는다
    assert all(r["covered"] for r in home["breakdown"])
    assert home["alert"] is None or "action" not in home["alert"]
    # 2트랙 과목 하나를 계획에서 빼면 그만큼이 계획에 없다
    term = [t for y in client.get("/api/roadmap", headers=h).json()["years"] for t in y["terms"]][6]
    item = next(i for i in term["items"] if i["tag"] == "2트랙")
    body = {"year": 4, "term": 1, "index": item["plan_index"], "name": item["name"]}
    assert client.post("/api/roadmap/items/remove", headers=h, json=body).status_code == 200
    home = client.get("/api/home", headers=h).json()
    track2 = home["breakdown"][1]
    assert not track2["covered"] and all(r["covered"] for r in home["breakdown"] if r is not track2)
    assert home["alert"] == {
        "title": "2트랙 3학점이 로드맵에 없어요",
        "body": "4학년 로드맵에 빅데이터 전공필수 과목 1개를 채워야 해요.",
        "action": {"label": "과목 고르기", "href": "/roadmap"},
    }


def test_홈_달성률은_교과와_비교과와_교외를_나눠_센다(client):
    h = finish_confirmed(client, "2471002")
    road = client.get("/api/home", headers=h).json()["roadmap"]
    lanes = {lane["label"]: lane for lane in road["lanes"]}
    assert list(lanes) == ["교과", "비교과", "교외"]
    assert lanes["교과"]["planned"] > lanes["교과"]["done"] > 0
    assert (lanes["비교과"]["planned"], lanes["교외"]["planned"]) == (0, 0)
    before = road["planned"]
    # 이번 학기에 담은 활동은 계획한 것에 들어가고, 아직 마친 것은 아니다
    now = {"year": 3, "term": 2}
    for body in (
        {"lane": "교외", "name": "앱 개발 동아리", "activity": "동아리"},
        {"lane": "자격증", "name": "내가 적은 자격증"},
        {"lane": "비교과", "name": "코딩 튜터링"},
    ):
        assert client.post("/api/roadmap/items", headers=h, json={**now, **body}).status_code == 200
    # 앞으로의 학기에 담은 것은 아직 세지 않는다
    later = {"year": 4, "term": 2, "lane": "교외", "name": "하계 인턴십", "activity": "인턴십"}
    assert client.post("/api/roadmap/items", headers=h, json=later).status_code == 200
    road = client.get("/api/home", headers=h).json()["roadmap"]
    lanes = {lane["label"]: lane for lane in road["lanes"]}
    assert (lanes["비교과"]["planned"], lanes["비교과"]["done"]) == (1, 0)
    assert (lanes["교외"]["planned"], lanes["교외"]["done"]) == (2, 0)  # 자격증은 교외에 함께 센다
    assert road["planned"] == before + 3 and road["done"] == lanes["교과"]["done"]


def test_홈_휴학이_있어도_들은_학기를_순서대로_붙인다(client):
    h = finish_confirmed(client, "2171001")  # 2021년 입학, 2027년에 4학년 2학기
    road = client.get("/api/home", headers=h).json()["roadmap"]
    assert [t["state"] for t in road["terms"][:8]] == ["past"] * 7 + ["current"]
    assert all(t["planned"] > 0 and t["percent"] == 100 for t in road["terms"][:7])


def test_홈_새내기는_탐색_로드맵_조합을_본다(client):
    h, _ = login(client, "2771003")
    step(client, h, "rules", {"way": "test"})
    take_test(client, h, {5: 2, 11: 2, 2: 2, 8: 1})
    step(client, h, "track1", {"unit_id": "sclscn-5330"})
    step(client, h, "direction", {"direction": "mix"})
    t2 = client.get("/api/onboarding/steps/track2", headers=h).json()
    step(client, h, "track2", {"unit_ids": [u["id"] for u in t2["groups"]["mix"][:2]]})
    home = client.get("/api/home", headers=h).json()
    road = home["roadmap"]
    assert road["kind"] == "explore" and len(road["combos"]) == 2
    assert road["combos"][0]["track1"] == "기업경영트랙"
    assert home["alert"] is None and home["requirements"]["gpa"]["value"] is None


# ---------- 로드맵 ----------
def test_로드맵은_계획대로면_졸업요건이_얼마나_채워지는지_준다(client):
    h = finish_confirmed(client, "2471002")  # 3학년 2학기, 모바일소프트웨어 × 빅데이터
    view = client.get("/api/roadmap", headers=h).json()
    groups = view["requirements"]
    titles = [g["title"] for g in groups]
    assert titles[:2] == ["1트랙 모바일소프트웨어트랙", "2트랙 빅데이터트랙"] and "교양" in titles
    track = groups[0]["rows"]
    assert [r["label"] for r in track] == ["전기", "전필", "전선"]
    # 초안이 남은 전필을 담아 두어서, 들은 것과 계획을 더하면 전필 기준을 채운다
    req = track[1]
    assert req["planned"] > 0 and req["done"] + req["planned"] >= req["required"]
    # 교양에는 선필교 분야 수 줄이 선필교 다음에 들어간다
    liberal = next(g for g in groups if g["title"] == "교양")["rows"]
    assert [r["label"] for r in liberal][:3] == ["교필", "선필교", "분야"] and liberal[2]["unit"] == "개"
    last = groups[-1]["rows"]
    assert last[-1]["label"] == "비교과" and last[-1]["unit"] == "P" and last[-1]["required"] == 800
    assert all(r["planned"] >= 0 for g in groups for r in g["rows"])
    # 자유선택 말고는 기준을 넘겨 보이지 않는다 (넘친 학점은 자유선택에 들어 있다)
    assert all(r["done"] + r["planned"] <= r["required"] for g in groups for r in g["rows"] if r["label"] != "자유선택")


def test_확정_로드맵은_지난_학기와_계획을_이어_보여준다(client):
    h = finish_confirmed(client, "2471002")  # 3학년 2학기 재학
    view = client.get("/api/roadmap", headers=h).json()
    assert view["kind"] == "main"
    terms = [t for y in view["years"] for t in y["terms"]]
    assert [t["state"] for t in terms[:8]] == ["done"] * 5 + ["current"] + ["planned"] * 2
    assert terms[0]["gpa"] is not None and terms[5]["gpa"] is None
    assert all(i["kind"] == "course" and not i["removable"] for i in terms[0]["items"])
    assert terms[0]["items"][0]["tag"] in ("1트랙", "2트랙", "교양", "일반선택")
    # 전공 과목은 이름 옆 태그로 전기·전필·전선을 가른다. 들은 과목과 계획 모두 같다
    taken = [i for t in terms[:5] for i in t["items"] if i["tag"] in ("1트랙", "2트랙")]
    assert taken and all(i["major"] in ("전기", "전필", "전선") for i in taken)
    assert all(i["major"] is None for t in terms[:5] for i in t["items"] if i["tag"] in ("교양", "일반선택"))
    plan_items = [i for i in terms[6]["items"] if i["kind"] == "plan"]
    assert plan_items and plan_items[0]["tag"] in ("1트랙", "2트랙")
    assert all(i["major"] in ("전기", "전필", "전선") for i in plan_items if i["tag"] in ("1트랙", "2트랙"))
    s = view["summary"]
    assert s["required"] == 130 and s["remaining"] == 130 - s["earned"] - s["in_progress"]
    assert s["planned"] == sum(t["credits"] for t in terms if t["state"] == "planned")


def test_계획에서_과목을_뺀다(client):
    h = finish_confirmed(client, "2471002")
    term = [t for y in client.get("/api/roadmap", headers=h).json()["years"] for t in y["terms"]][6]
    target = next(i for i in term["items"] if i["kind"] == "plan" and i["credits"])
    body = {"year": term["year"], "term": term["term"], "index": target["plan_index"], "name": target["name"]}
    assert client.post("/api/roadmap/items/remove", headers=h, json=body).status_code == 200
    after = [t for y in client.get("/api/roadmap", headers=h).json()["years"] for t in y["terms"]][6]
    assert after["credits"] == term["credits"] - target["credits"]
    assert len(after["items"]) == len(term["items"]) - 1
    # 같은 자리에 다른 과목이 와 있으면 지우지 않는다 (화면이 오래된 경우)
    assert client.post("/api/roadmap/items/remove", headers=h, json=body).status_code == 409


def test_담은_비교과는_운영_학기에_들어간다(client):
    h = finish_confirmed(client, "2471002")  # 달력으로 2026년 2학기 = 3학년 2학기
    row = {
        "id": 77,
        "title": "겨울 캠프",
        "url": "https://example.test/77",
        "points": 30,
        "apply_start": "2026-11-01T00:00:00+09:00",
        "apply_end": "2099-01-01T00:00:00+09:00",
        "run_start": "2027-01-10T10:00:00+09:00",  # 겨울방학은 앞 학기로 본다
        "run_end": "2027-01-12T10:00:00+09:00",
    }
    spring = {**row, "id": 78, "title": "봄 특강", "run_start": "2027-04-01T10:00:00+09:00"}
    store.sync_programs([row, spring])
    for pid in (77, 78):
        client.put(f"/api/programs/{pid}/saved", headers=h, json={"saved": True})
    assert client.get("/api/programs/77", headers=h).json()["roadmap_term"] == {"year": 3, "term": 2}
    terms = [t for y in client.get("/api/roadmap", headers=h).json()["years"] for t in y["terms"]]
    assert [i["name"] for i in terms[5]["items"] if i["kind"] == "program"] == ["겨울 캠프"]
    assert [i["name"] for i in terms[6]["items"] if i["kind"] == "program"] == ["봄 특강"]


def test_탐색_로드맵은_조합별로_보여준다(client):
    h, _ = login(client, "2771003")
    step(client, h, "rules", {"way": "test"})
    take_test(client, h, {5: 2, 11: 2, 2: 2, 8: 1})
    step(client, h, "track1", {"unit_id": "sclscn-5330"})
    step(client, h, "direction", {"direction": "mix"})
    t2 = client.get("/api/onboarding/steps/track2", headers=h).json()
    step(client, h, "track2", {"unit_ids": [u["id"] for u in t2["groups"]["mix"][:2]]})
    view = client.get("/api/roadmap", headers=h).json()
    assert view["kind"] == "explore" and [c["label"] for c in view["combos"]] == ["A안", "B안"]
    first = view["combos"][0]
    assert first["track1"] == "기업경영트랙" and [s["title"] for s in first["sections"]] == [
        "1학년",
        "2학년",
        "3~4학년",
    ]
    assert first["sections"][1]["items"]
    assert client.get("/api/roadmap/track-change", headers=h).status_code in (200, 409)


def test_트랙_바꿔보기(client):
    h = finish_confirmed(client, "2171001")  # 웹공학 × 빅데이터
    options = client.get("/api/roadmap/track-change", headers=h).json()
    assert options["track1"]["name"] == "웹공학트랙" and options["track2"]["name"] == "빅데이터트랙"
    # 고르는 칸에는 소속 학부의 트랙이 지금 트랙까지 모두 나온다
    names = [o["name"] for o in options["options"]]
    assert {"모바일소프트웨어트랙", "웹공학트랙", "빅데이터트랙"} <= set(names)
    assert options["division"] == "컴퓨터공학부"
    by_name = {o["name"]: o for o in options["options"]}
    # 지금 트랙은 그 자리에서 들은 전공 과목이 모두 그대로 인정된다
    assert by_name["웹공학트랙"]["recognized"]["1"] >= by_name["모바일소프트웨어트랙"]["recognized"]["1"] > 0
    assert all(o["recognized"]["2"] >= 0 for o in options["options"])
    body = {"type": "conv1", "track1": MOBILE_ID, "track2": options["track2"]["id"]}
    result = client.post("/api/graduation/simulate", headers=h, json=body).json()
    assert result["changed_slots"] == [1]
    assert result["changes"] and all("movable_category" in c for c in result["changes"])
    changed = {c["name"] for c in result["changes"]}
    assert result["unchanged"] and not changed & {c["name"] for c in result["unchanged"]}
    assert result["after"]["tracks"][0]["need"] >= result["before"]["tracks"][0]["need"]


MOBILE_ID = "eng-4889"


def test_트랙_바꿔보기는_다른_학부의_트랙을_학부별로_보여준다(client):
    h = finish_confirmed(client, "2171001")  # 컴퓨터공학부, 주간
    own = {o["id"] for o in client.get("/api/roadmap/track-change", headers=h).json()["options"]}
    view = client.get("/api/roadmap/track-change/units", headers=h).json()
    assert view["day_night"] == "주간"
    divisions = [g["division"] for g in view["groups"]]
    assert divisions == sorted(divisions) and len(divisions) > 3
    units = [u for g in view["groups"] for u in g["units"]]
    assert not own & {u["id"] for u in units}  # 소속 학부의 고르는 칸에 있는 트랙은 다시 나오지 않는다
    assert {"id", "name", "summary", "cross_only", "recognized"} <= set(units[0])
    business = next(u for u in units if u["name"] == "기업경영트랙")
    assert business["summary"] and not business["cross_only"]
    # 주간 학생에게 야간에만 열리는 트랙은 2트랙으로만 고를 수 있다고 표시한다
    assert any(u["cross_only"] for u in units)
    # 다른 학부의 트랙으로도 계산이 된다
    body = {"type": "conv1", "track1": "eng-4875", "track2": business["id"]}
    track1 = client.get("/api/roadmap/track-change", headers=h).json()["track1"]["id"]
    result = client.post("/api/graduation/simulate", headers=h, json={**body, "track1": track1})
    assert result.status_code == 200 and result.json()["changed_slots"] == [2]
    assert client.get("/api/roadmap/track-change/units").status_code == 401


# ---------- 학점 인정 · MD (시안 3f, 3g, 3i) ----------
def _year_terms(client, h, year):
    view = client.get("/api/roadmap", headers=h).json()
    return next(y for y in view["years"] if y["year"] == year)["terms"]


def test_학점_인정을_담고_고친다(client):
    h = finish_confirmed(client, "2471002")
    params = {"year": 4, "term": 1, "tab": "recognition"}
    tab = client.get("/api/roadmap/add-options", headers=h, params=params).json()
    assert [g["name"] for g in tab["groups"]] == ["산학협력", "글로벌리더", "창업실습", "진로탐색"]
    assert tab["online"] == []  # 인증키가 없으면 K-MOOC를 보여주지 않는다
    body = {"year": 4, "term": 1, "group": "industry", "program": "ipp-long", "credits": 15}
    r = client.post("/api/roadmap/recognition", headers=h, json=body)
    assert r.status_code == 200, r.text
    assert client.post("/api/roadmap/recognition", headers=h, json=body).status_code == 409  # 같은 학기에 두 번
    term = _year_terms(client, h, 4)[0]
    item = next(i for i in term["items"] if i.get("lane") == "학점인정")
    assert (item["name"], item["tag"], item["credits"]) == ("IPP장기현장실습", "산학협력", 15)
    fixed = {**body, "credits": 12, "index": item["plan_index"]}
    assert client.post("/api/roadmap/recognition", headers=h, json=fixed).status_code == 200
    tab = client.get("/api/roadmap/add-options", headers=h, params=params).json()
    ipp = next(p for p in tab["groups"][0]["programs"] if p["id"] == "ipp-long")
    assert (ipp["state"], ipp["credits"]) == ("added", 12)
    # 빼기는 다른 계획 항목과 같다
    remove = {"year": 4, "term": 1, "index": item["plan_index"], "name": item["name"]}
    assert client.post("/api/roadmap/items/remove", headers=h, json=remove).status_code == 200
    # 홈의 달성률과 졸업요건은 그대로 열린다
    assert client.get("/api/home", headers=h).status_code == 200


def test_K_MOOC_강좌를_찾아_담는다(client, monkeypatch):
    from app.kmooc import KmoocError, kmooc

    def course(id, name, org, org_name, hours=15):
        base = {"id": id, "name": name, "org": org, "org_name": org_name, "start": 0, "end": 0}
        return {**base, "playtime": hours * 3600, "video": hours * 1500, "certificate": True}

    courses = [
        course("1", "경제학 입문", "SNU", "서울대학교"),
        course("2", "AI 입문", "HansungK", "한성대학교"),
        course("3", "AI 짧은 강의", "EBS", "EBS", hours=1),
    ]
    monkeypatch.setenv("KMOOC_API_KEY", "test")
    monkeypatch.setattr(kmooc, "courses", lambda: courses)
    monkeypatch.setattr(kmooc, "detail", lambda c: c)
    h = finish_confirmed(client, "2471002")
    at = {"year": 4, "term": 1}

    def listed(**params):
        r = client.get("/api/roadmap/kmooc", headers=h, params={**at, **params})
        return [(c["id"], c["credits"], c["state"]) for c in r.json()["courses"]]

    assert listed() == [("2", 1, "open")]  # 찾는 말이 없으면 한성대 강좌
    assert listed(q="입문") == [("2", 1, "open"), ("1", 1, "open")]  # 한성대 강좌가 먼저
    assert listed(q="짧은") == []  # 학점이 나오지 않는 강좌
    r = client.post("/api/roadmap/kmooc", headers=h, json={**at, "course": "2"})
    assert r.status_code == 200, r.text
    assert client.post("/api/roadmap/kmooc", headers=h, json={**at, "course": "2"}).status_code == 409
    assert client.post("/api/roadmap/kmooc", headers=h, json={**at, "course": "9"}).status_code == 404
    assert listed() == [("2", 1, "added")] and listed(term=2) == [("2", 1, "elsewhere")]
    tab = client.get("/api/roadmap/add-options", headers=h, params={**at, "tab": "recognition"}).json()
    assert [(x["name"], x["used"], x["max"]) for x in tab["online"][0]["limits"]] == [
        ("K-MOOC", 0, 3),
        ("한성대 강좌", 1, 3),
    ]

    def fail():
        raise KmoocError("x")

    monkeypatch.setattr(kmooc, "courses", fail)
    assert client.get("/api/roadmap/kmooc", headers=h, params=at).status_code == 502


def test_MD를_고르고_과목을_담고_뺀다(client):
    h = finish_confirmed(client, "2471002")
    assert client.get("/api/roadmap", headers=h).json()["md"] is None
    options = client.get("/api/roadmap/md-options", headers=h).json()["options"]
    md = next(o for o in options if o["name"] == "안전·신뢰 AI 전문가 과정")
    assert (md["type"], md["kind"]) == (1, "융합형")
    assert client.put("/api/roadmap/md", headers=h, json={"md_id": "nope"}).status_code == 404
    assert client.put("/api/roadmap/md", headers=h, json={"md_id": md["id"]}).status_code == 200
    view = client.get("/api/roadmap", headers=h).json()["md"]
    assert view["name"] == md["name"] and view["required"] == 9 and len(view["courses"]) == 4
    # 초안이 학기를 꽉 채워 두어 담을 학기가 없다. 4학년 과목을 비운다
    assert client.post("/api/roadmap/md/items", headers=h, json={"name": "인공지능 보안"}).status_code == 409
    for term in _year_terms(client, h, 4):
        for item in reversed(term["items"]):
            if item["removable"] and item["kind"] == "plan":
                body = {"year": 4, "term": term["term"], "index": item["plan_index"], "name": item["name"]}
                assert client.post("/api/roadmap/items/remove", headers=h, json=body).status_code == 200
    r = client.post("/api/roadmap/md/items", headers=h, json={"name": "인공지능 보안"})
    assert r.status_code == 200, r.text
    view = client.get("/api/roadmap", headers=h).json()
    row = next(c for c in view["md"]["courses"] if c["name"] == "인공지능 보안")
    assert row["state"] == "planned" and view["md"]["planned"] == 3
    tagged = [i for y in view["years"] for t in y["terms"] for i in t["items"] if i["md"]]
    assert [i["name"] for i in tagged] == ["인공지능 보안"]
    assert client.post("/api/roadmap/md/items", headers=h, json={"name": "없는 과목"}).status_code == 409
    assert client.put("/api/roadmap/md", headers=h, json={"md_id": None}).status_code == 200
    assert client.get("/api/roadmap", headers=h).json()["md"] is None
