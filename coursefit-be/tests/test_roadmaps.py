"""로드맵 여러 개와 지난 활동 (시안 3c, 3a-5). 학생은 모두 가상이다 (tests/fixtures/students.json)."""

import pytest
from fastapi.testclient import TestClient

from app.catalog import get_catalog
from app.main import app
from app.models import Program
from app.rules import roadmaps
from app.store import store
from tests.students import load
from tests.test_api import finish_confirmed
from tests.test_seniors import JOB, JUNIOR, SENIOR


@pytest.fixture
def client():
    store.reset()
    return TestClient(app)


def view(client, h, roadmap_id=None):
    r = client.get("/api/roadmap" + (f"?id={roadmap_id}" if roadmap_id else ""), headers=h)
    assert r.status_code == 200, r.text
    return r.json()


def make(client, h, name, source="copy", **more):
    r = client.post("/api/roadmaps", headers=h, json={"name": name, "source": source, **more})
    assert r.status_code == 200, r.text
    return r.json()


def planned_names(road):
    return [i["name"] for y in road["years"] for t in y["terms"] for i in t["items"] if i["kind"] == "plan"]


# ---------- 규칙 ----------
def test_로드맵_이름을_정한다():
    assert roadmaps.default_name({"로드맵 1", "로드맵 3"}) == "로드맵 2"
    assert roadmaps.clean_name("  취업   준비 ", set()) == "취업 준비"
    for bad in ("  ", "열두 글자가 넘는 긴 이름이에요", "로드맵 1"):
        with pytest.raises(ValueError):
            roadmaps.clean_name(bad, {"로드맵 1"})


def test_선배의_트랙은_고를_수_있을_때만_따라_한다():
    catalog, junior = get_catalog(), load()[JUNIOR]  # 모바일SW × 빅데이터
    one, two = junior.program.track1, junior.program.track2
    assert roadmaps.senior_program(junior, [two, one], catalog) is None  # 순서만 다른 같은 조합
    web = "eng-4910"
    for tracks in ([one, web], [web, one]):  # 내 1트랙이 있으면 1트랙은 그대로 둔다
        program = roadmaps.senior_program(junior, tracks, catalog)
        assert (program.track1, program.track2) == (one, web)
    assert roadmaps.senior_program(junior, ["design-5175", "design-5147"], catalog) is None  # 다른 학부의 1트랙
    single = junior.model_copy(update={"program": Program(type="intensive", track1=one, status="confirmed")})
    assert roadmaps.senior_program(single, [one, web], catalog) is None


def test_지난_학기에만_활동을_적는다():
    junior = load()[JUNIOR]  # 3학년 2학기 수강 중
    items = roadmaps.add_past(junior, 1, 1, "비교과", " 신입생 진로캠프 ")
    assert items[0].name == "신입생 진로캠프"
    for args in (
        (3, 2, "비교과", "a"),  # 지금 학기
        (1, 1, "교과", "a"),
        (1, 1, "비교과", " "),
        (1, 1, "교외", "a"),  # 어떤 활동인지 고르지 않았다
    ):
        with pytest.raises(ValueError):
            roadmaps.add_past(junior, *args)
    after = junior.model_copy(update={"past_activities": roadmaps.add_past(junior, 1, 1, "자격증", "SQLD")})
    with pytest.raises(ValueError):
        roadmaps.add_past(after, 2, 1, "자격증", "sqld".upper())  # 자격증은 한 번만
    with pytest.raises(ValueError):
        roadmaps.remove_past(after, 0, "다른 이름")
    assert roadmaps.remove_past(after, 0, "SQLD") == []


# ---------- API ----------
def test_로드맵을_세_개까지_만든다(client):
    h = finish_confirmed(client, JUNIOR)
    first = view(client, h)
    assert (first["name"], first["main"], first["next_name"], first["limit"]) == ("로드맵 1", True, "로드맵 2", 3)
    assert first["roadmaps"] == [
        {
            "id": first["id"],
            "name": "로드맵 1",
            "main": True,
            "tracks": ["모바일소프트웨어트랙", "빅데이터트랙"],
            "graduates": {"year": 4, "term": 2},
        }
    ]
    copied = view(client, h, make(client, h, "로드맵 2")["id"])
    assert copied["main"] is False and planned_names(copied) == planned_names(first) != []
    blank = view(client, h, make(client, h, "빈 로드맵", "blank")["id"])
    assert planned_names(blank) == []
    # 지난 학기 기록은 그대로다
    taken = [i["name"] for t in blank["years"][0]["terms"] for i in t["items"]]
    assert taken == [i["name"] for t in first["years"][0]["terms"] for i in t["items"]] != []
    r = client.post("/api/roadmaps", headers=h, json={"name": "넷째", "source": "blank"})
    assert r.status_code == 409
    same = client.put(f"/api/roadmaps/{blank['id']}", headers=h, json={"name": "로드맵 2"})
    assert same.status_code == 422
    assert client.put(f"/api/roadmaps/{blank['id']}", headers=h, json={"name": "도전"}).json()["name"] == "도전"
    assert [r["name"] for r in view(client, h)["roadmaps"]] == ["로드맵 1", "로드맵 2", "도전"]


def test_로드맵마다_따로_고친다(client):
    h = finish_confirmed(client, JUNIOR)
    main = view(client, h)
    spare = make(client, h, "로드맵 2", "blank")["id"]
    item = {"year": 4, "term": 1, "lane": "자격증", "name": "정보처리기사", "roadmap_id": spare}
    assert client.post("/api/roadmap/items", headers=h, json=item).status_code == 200
    assert planned_names(view(client, h, spare)) == ["정보처리기사"]
    assert planned_names(view(client, h)) == planned_names(main)
    added = client.post("/api/roadmap/terms", headers=h, json={"roadmap_id": spare}).json()
    assert added == {"year": 5, "term": 1}
    assert [y["year"] for y in view(client, h)["years"]] == [1, 2, 3, 4]
    body = {**added, "roadmap_id": spare}
    assert client.post("/api/roadmap/terms/remove", headers=h, json=body).status_code == 200
    q = f"year=4&term=1&tab=certificate&q=정보처리기사&roadmap_id={spare}"
    options = client.get(f"/api/roadmap/add-options?{q}", headers=h).json()["results"]
    assert next(o for o in options if o["name"] == "정보처리기사")["state"] == "added"
    remove = {"year": 4, "term": 1, "index": 0, "name": "정보처리기사", "roadmap_id": spare}
    assert client.post("/api/roadmap/items/remove", headers=h, json=remove).status_code == 200
    assert planned_names(view(client, h, spare)) == []


def test_대표를_바꾸고_지운다(client):
    h = finish_confirmed(client, JUNIOR)
    main = view(client, h)["id"]
    spare = make(client, h, "로드맵 2", "blank")["id"]
    assert client.post(f"/api/roadmaps/{main}/remove", headers=h).status_code == 409  # 대표는 못 지운다
    assert client.put(f"/api/roadmaps/{spare}/main", headers=h).status_code == 200
    now = view(client, h)
    assert (now["id"], now["main"]) == (spare, True) and planned_names(now) == []
    assert view(client, h, main)["main"] is False
    assert client.post(f"/api/roadmaps/{main}/remove", headers=h).status_code == 200
    assert [r["id"] for r in view(client, h, main)["roadmaps"]] == [spare]  # 지운 번호를 달라면 대표를 준다
    # 홈도 대표 로드맵을 따른다
    assert client.get("/api/home", headers=h).json()["roadmap"]["kind"] == "main"


def test_남의_로드맵은_고치지_못한다(client):
    senior, junior = finish_confirmed(client, SENIOR), finish_confirmed(client, JUNIOR)
    theirs = view(client, senior)["id"]
    assert view(client, junior, theirs)["id"] != theirs
    assert client.put(f"/api/roadmaps/{theirs}", headers=junior, json={"name": "내 것"}).status_code == 404
    assert client.put(f"/api/roadmaps/{theirs}/main", headers=junior).status_code == 404
    assert client.post(f"/api/roadmaps/{theirs}/remove", headers=junior).status_code == 404
    item = {"year": 4, "term": 1, "lane": "자격증", "name": "SQLD", "roadmap_id": theirs}
    assert client.post("/api/roadmap/items", headers=junior, json=item).status_code == 404
    assert view(client, junior)["main"] is True and view(client, senior)["main"] is True


def test_선배_로드맵에서_가져온다(client):
    senior, junior = finish_confirmed(client, SENIOR), finish_confirmed(client, JUNIOR)
    for body in (
        {"year": 4, "term": 2, "lane": "자격증", "name": "정보처리기사"},
        {"year": 4, "term": 2, "lane": "교외", "name": "하계 인턴십", "activity": "인턴십"},
    ):
        assert client.post("/api/roadmap/items", headers=senior, json=body).status_code == 200
    assert client.put("/api/seniors/me", headers=senior, json=JOB).status_code == 200
    [item] = client.get("/api/seniors/ranking?scope=all", headers=junior).json()["items"]

    made = make(client, junior, "선배처럼", "senior", shared_id=item["id"])
    road = view(client, junior, made["id"])
    names = planned_names(road)
    assert made["taken"] == len(names) > 2 and {"정보처리기사", "하계 인턴십"} <= set(names)
    # 선배(웹공학 × 빅데이터)의 트랙도 따라간다: 내게 있던 빅데이터와 선배의 웹공학
    assert {t["name"] for t in (road["student"]["program"]["track1"], road["student"]["program"]["track2"])} == {
        "웹공학트랙",
        "빅데이터트랙",
    }
    # 지난 학기에 들은 과목은 그대로고, 학기마다 담을 수 있는 학점을 넘지 않는다
    terms = [t for y in road["years"] for t in y["terms"]]
    assert all(t["credits"] <= t["max_credits"] for t in terms if t["state"] == "planned")
    # 대표로 정하기 전에는 내 트랙이 그대로다
    assert (
        client.get("/api/me", headers=junior).json()["student"]["program"]["track1"]["name"] == "모바일소프트웨어트랙"
    )
    home = client.get("/api/home", headers=junior).json()
    assert home["student"]["program"]["track1"]["name"] == "모바일소프트웨어트랙"
    client.put(f"/api/roadmaps/{made['id']}/main", headers=junior)
    home = client.get("/api/home", headers=junior).json()
    assert {home["student"]["program"][k]["name"] for k in ("track1", "track2")} == {"웹공학트랙", "빅데이터트랙"}
    # 실제 트랙은 바뀌지 않는다
    assert (
        client.get("/api/me", headers=junior).json()["student"]["program"]["track1"]["name"] == "모바일소프트웨어트랙"
    )
    r = client.post("/api/roadmaps", headers=junior, json={"name": "x", "source": "senior", "shared_id": 999})
    assert r.status_code == 404


def test_대표를_바꾸면_공개한_로드맵도_바뀐다(client):
    senior, junior = finish_confirmed(client, SENIOR), finish_confirmed(client, JUNIOR)
    assert client.put("/api/seniors/me", headers=senior, json=JOB).status_code == 200
    settings = client.get("/api/seniors/me", headers=senior).json()
    assert [r["name"] for r in settings["roadmaps"]] == ["로드맵 1"]
    spare = make(client, senior, "로드맵 2", "blank")["id"]
    body = {"year": 4, "term": 2, "lane": "자격증", "name": "SQLD", "roadmap_id": spare}
    assert client.post("/api/roadmap/items", headers=senior, json=body).status_code == 200
    [item] = client.get("/api/seniors/ranking?scope=all", headers=junior).json()["items"]
    assert item["activities"]["items"] == []  # 대표가 아닌 로드맵은 보이지 않는다
    client.put(f"/api/roadmaps/{spare}/main", headers=senior)
    [item] = client.get("/api/seniors/ranking?scope=all", headers=junior).json()["items"]
    assert item["activities"]["items"] == [{"lane": "자격증", "name": "SQLD"}]


def test_다른_조합의_로드맵을_공개하면_그_조합으로_보인다(client):
    senior, junior = finish_confirmed(client, SENIOR), finish_confirmed(client, JUNIOR)
    assert client.put("/api/seniors/me", headers=senior, json=JOB).status_code == 200
    [item] = client.get("/api/seniors/ranking?scope=all", headers=junior).json()["items"]
    made = make(client, junior, "선배처럼", "senior", shared_id=item["id"])
    client.put(f"/api/roadmaps/{made['id']}/main", headers=junior)
    body = {**JOB, "outcome": "재학 중", "career": {"word": "해커톤은 꼭 나가 보세요"}}
    assert client.put("/api/seniors/me", headers=junior, json=body).status_code == 200
    items = client.get("/api/seniors/ranking?scope=combo", headers=senior).json()["items"]
    assert {i["own"] for i in items} == {True, False}  # 이제 같은 조합이다


def test_지난_활동은_모든_로드맵과_공개_내용에_보인다(client):
    senior, junior = finish_confirmed(client, SENIOR), finish_confirmed(client, JUNIOR)
    past = {"year": 1, "term": 1, "lane": "비교과", "name": "신입생 진로캠프"}
    before = client.get("/api/home", headers=senior).json()["roadmap"]
    assert client.post("/api/roadmap/past", headers=senior, json=past).status_code == 200
    assert client.post("/api/roadmap/past", headers=senior, json=past).status_code == 409  # 같은 것을 또 적었다
    assert client.post("/api/roadmap/past", headers=senior, json={**past, "year": 4, "term": 2}).status_code == 409
    spare = make(client, senior, "로드맵 2", "blank")["id"]
    for roadmap_id in (None, spare):
        items = view(client, senior, roadmap_id)["years"][0]["terms"][0]["items"]
        record = next(i for i in items if i["kind"] == "record")
        assert (record["name"], record["tag"], record["record_index"]) == ("신입생 진로캠프", "비교과", 0)
    after = client.get("/api/home", headers=senior).json()["roadmap"]
    assert after["done"] == before["done"] + 1
    assert client.put("/api/seniors/me", headers=senior, json=JOB).status_code == 200
    [item] = client.get("/api/seniors/ranking?scope=all", headers=junior).json()["items"]
    assert {"lane": "비교과", "name": "신입생 진로캠프"} in item["activities"]["items"]
    remove = {"index": 0, "name": "신입생 진로캠프"}
    assert client.post("/api/roadmap/past/remove", headers=senior, json=remove).status_code == 200
    assert client.post("/api/roadmap/past/remove", headers=senior, json=remove).status_code == 409


def test_취업현황을_본다(client):
    senior, junior = finish_confirmed(client, SENIOR), finish_confirmed(client, JUNIOR)
    assert client.put("/api/seniors/me", headers=senior, json=JOB).status_code == 200
    out = client.get("/api/seniors/careers", headers=junior).json()
    assert (out["count"], out["answered"]) == (0, 0)  # 조합이 다르다
    out = client.get("/api/seniors/careers?group=track2", headers=junior).json()  # 빅데이터는 같다
    assert (out["count"], out["answered"], out["jobs"]) == (1, 1, [{"label": "앱 개발자", "percent": 100}])
    assert client.get("/api/seniors/careers", headers=senior).json()["count"] == 0  # 내 것은 세지 않는다
