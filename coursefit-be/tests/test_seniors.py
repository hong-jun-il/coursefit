"""선배 로드맵: 공개 내용, 견주기, 랭킹, 담기. 학생은 모두 가상이다 (tests/fixtures/students.json)."""

import json
from datetime import datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import insert

from app import db
from app.main import app
from app.models import Program
from app.rules import seniors
from app.store import store
from tests.students import load
from tests.test_api import finish_confirmed

SENIOR, JUNIOR = "2171001", "2471002"  # 21학번 웹공학 × 빅데이터 4학년 2학기, 24학번 모바일SW × 빅데이터 3학년 2학기
JOB = {
    "public": True,
    "outcome": "취업",
    "career": {
        "company": "가상회사",
        "role": "앱 개발자",
        "links": ["github.com/mock", "  "],
        "word": "앱을 직접 출시해 보세요",
    },
    "show": {"grades": False},
}


@pytest.fixture
def client():
    store.reset()
    return TestClient(app)


# ---------- 규칙 ----------
def test_카드는_학생이_켠_것만_보여준다():
    job = {"company": "가상회사", "role": "앱 개발자", "links": ["https://github.com/mock"]}
    on = {"outcome": True, "company": True, "role": True}
    assert seniors.card(2021, "취업", job, on, 4, 2) == {
        "cohort": "21학번",
        "result": "취업",
        "job": "앱 개발자",
        "place": "가상회사",
        "links": ["https://github.com/mock"],
        "word": None,
        "picks": [],
    }
    # 기업명을 끄면 직무만 보인다
    off = seniors.card(2021, "취업", job, {**on, "company": False}, 4, 2)
    assert (off["job"], off["place"]) == ("앱 개발자", None)
    # 결과를 끄면 진로도 링크도 없다
    hidden = seniors.card(2021, "취업", job, {**on, "outcome": False}, 4, 2)
    assert hidden == {
        "cohort": "21학번",
        "result": None,
        "job": None,
        "place": None,
        "links": [],
        "word": None,
        "picks": [],
    }
    # 한마디는 진로를 숨겨도 보인다
    word = {
        "word": "해커톤은 꼭 나가 보세요",
        "picks": [{"lane": "비교과", "name": "교내 해커톤", "year": 3, "term": 1}],
    }
    shown = seniors.card(2021, "취업", word, {**on, "outcome": False}, 4, 2)
    assert (shown["word"], shown["picks"]) == ("해커톤은 꼭 나가 보세요", ["교내 해커톤"])
    school = {"school": "한성대학교 대학원", "major": "인공지능"}
    grad = seniors.card(2024, "진학", school, {**on, "role": False}, 4, 2)
    assert (grad["result"], grad["job"], grad["place"]) == ("대학원", None, "한성대학교 대학원")
    now = seniors.card(2024, "재학 중", {}, on, 3, 2)
    assert (now["result"], now["job"]) == ("재학 중", "3학년 2학기")
    etc = seniors.card(2024, "기타", {}, on, 4, 2)
    assert (etc["result"], etc["job"]) == ("기타", None)


@pytest.mark.parametrize(
    "bad",
    [
        "javascript:alert(1)",
        "javascript://a.com/%0aalert(1)",
        "ftp://a.com",
        "https://id:pw@a.com",
        "그냥 글",
        "localhost",
        "http://127.0.0.1",
        "a" * 300 + ".com",
        'https://a.com/"onclick',
    ],
)
def test_열면_안_되는_링크는_받지_않는다(bad):
    assert seniors.clean_link(bad) is None


def test_링크를_다듬는다():
    assert seniors.clean_link(" linkedin.com/in/mock ") == "https://linkedin.com/in/mock"
    assert seniors.clean_link("http://blog.example.com/a?b=1") == "http://blog.example.com/a?b=1"
    career = seniors.clean_career(
        "취업", {"company": "가상회사", "links": ["a.com", "https://a.com", "javascript:x"]}, []
    )
    assert career == {"company": "가상회사", "role": None, "links": ["https://a.com"], "word": None, "picks": []}
    assert seniors.clean_career("재학 중", {"role": "x", "links": ["a.com"]}, [])["links"] == ["https://a.com"]


def test_한마디는_조언_한_줄과_이미_한_것_가운데_세_개까지_추천한다():
    data = {
        "terms": [
            {
                "year": 2,
                "term": 2,
                "items": [{"lane": "교과", "name": "자료구조"}, {"lane": "비교과", "name": "해커톤"}],
            },
            {
                "year": 3,
                "term": 1,
                "items": [{"lane": "교과", "name": "운영체제"}, {"lane": "비교과", "name": "해커톤"}],
            },
            {"year": 3, "term": 2, "items": [{"lane": "자격증", "name": "SQLD"}]},
            {"year": 4, "term": 1, "items": [{"lane": "교외", "name": "하계 인턴십"}]},  # 아직 하지 않은 학기
        ]
    }
    candidates = seniors.pick_candidates(data, 3, 2)
    # 최근 학기부터, 같은 것은 마지막으로 한 학기로 한 번만
    assert [(c["name"], c["year"], c["term"]) for c in candidates] == [
        ("SQLD", 3, 2),
        ("운영체제", 3, 1),
        ("해커톤", 3, 1),
        ("자료구조", 2, 2),
    ]
    picks = [
        {"lane": "교외", "name": "하계 인턴십", "year": 4, "term": 1},  # 하지 않은 것은 고를 수 없다
        {"lane": "비교과", "name": "해커톤", "year": 1, "term": 1},  # 학기는 후보의 것을 쓴다
        {"lane": "비교과", "name": "해커톤", "year": 3, "term": 1},
        {"lane": "교과", "name": "자료구조", "year": 2, "term": 2},
        {"lane": "자격증", "name": "SQLD", "year": 3, "term": 2},
        {"lane": "교과", "name": "운영체제", "year": 3, "term": 1},
    ]
    career = seniors.clean_career("재학 중", {"word": "  해커톤은   꼭 나가 보세요 ", "picks": picks}, candidates)
    assert career["word"] == "해커톤은 꼭 나가 보세요"
    assert [(p["name"], p["year"]) for p in career["picks"]] == [("해커톤", 3), ("자료구조", 2), ("SQLD", 3)]
    assert seniors.missing_field("재학 중", {**career, "word": None}) == "조언 한 줄"
    assert seniors.missing_field("취업", {"word": "x"}) == "직무"  # 진로 칸부터 알려 준다
    assert seniors.missing_field("재학 중", career) is None


def test_공개_내용에는_자리만_잡은_항목과_이름이_없고_성적은_켰을_때만_넣는다():
    view = {
        "years": [
            {
                "year": 1,
                "terms": [
                    {
                        "year": 1,
                        "term": 1,
                        "state": "done",
                        "items": [
                            {"kind": "course", "name": "자료구조", "code": "V1", "slot": 1, "tag": "전공필수",
                             "credits": 3, "grade": "A+"},
                            {"kind": "plan", "name": "자유선택", "code": None, "tag": "자유선택", "credits": 3},
                            {"kind": "plan", "name": "비교과 프로그램", "tag": "비교과", "credits": None},
                            {"kind": "plan", "name": "하계 인턴십", "tag": "교외", "credits": None,
                             "activity": "인턴십"},
                        ],
                    }
                ],
            }
        ]
    }  # fmt: skip
    program = Program(track1="t1", track2="t2", status="confirmed")
    hidden = seniors.snapshot(view, program, grades=False)
    assert hidden.pop("tracks") == ["t1", "t2"]
    assert hidden == {
        "terms": [
            {
                "year": 1,
                "term": 1,
                "items": [
                    {
                        "lane": "교과",
                        "name": "자료구조",
                        "tag": "전공필수",
                        "code": "V1",
                        "credits": 3,
                        "unit_id": "t1",
                    },
                    {"lane": "교외", "name": "하계 인턴십", "tag": "교외", "activity": "인턴십"},
                ],
            }
        ]
    }
    shown = seniors.snapshot(view, program, grades=True)
    assert shown["terms"][0]["items"][0]["grade"] == "A+"


def test_주요_활동은_종류마다_하나씩_먼저_뽑는다():
    data = {
        "terms": [
            {"items": [{"lane": "교외", "name": "동아리"}, {"lane": "교외", "name": "인턴십"}]},
            {"items": [{"lane": "자격증", "name": "정보처리기사"}, {"lane": "교과", "name": "자료구조"}]},
            {"items": [{"lane": "비교과", "name": "해커톤"}, {"lane": "자격증", "name": "SQLD"}]},
        ]
    }
    assert seniors.activities(data) == {
        "items": [
            {"lane": "자격증", "name": "정보처리기사"},
            {"lane": "비교과", "name": "해커톤"},
            {"lane": "교외", "name": "동아리"},
        ],
        "more": 2,
    }


def test_지난_학기의_항목은_담을_수_있는_가까운_학기로_옮긴다():
    junior = load()[JUNIOR]  # 3학년 2학기 수강 중
    assert seniors.take_term(junior, 3, 1, "교과") == (4, 1)  # 수강 중인 학기에는 과목을 담을 수 없다
    assert seniors.take_term(junior, 3, 1, "교외") == (3, 2)
    assert seniors.take_term(junior, 4, 2, "교과") == (4, 2)


def test_견줄_학기_네_개를_고른다():
    assert seniors.term_window(0) == [0, 1, 2, 3]
    assert seniors.term_window(5) == [4, 5, 6, 7]  # 3학년 2학기면 3-1부터 4-2까지
    assert seniors.term_window(7) == [4, 5, 6, 7]
    assert seniors.term_window(8) == [5, 6, 7, 8]  # 초과학기
    # 보려는 학기가 그 안에 없으면 그 학기가 들어가게 옮긴다
    assert seniors.term_window(5, 6) == [4, 5, 6, 7]
    assert seniors.term_window(0, 6) == [4, 5, 6, 7]
    assert seniors.term_window(5, 0) == [0, 1, 2, 3]


def test_이번_학기는_그_학기를_보낸_선배만_센다():
    def row(sid, year, term, *items):
        data = {"terms": [{"year": 3, "term": 2, "items": [{"lane": lane, "name": name} for lane, name in items]}]}
        return {"id": sid, "year": year, "term": term, "data": data}

    rows = [
        row(1, 4, 2, ("교과", "운영체제"), ("교과", "운영 체제"), ("자격증", "SQLD")),  # 같은 사람의 같은 과목은 한 번
        row(2, 3, 2, ("교과", "알고리즘"), ("교과", "운영체제")),
        row(3, 3, 1, ("교과", "운영체제")),  # 아직 3학년 2학기가 아니라 계획일 뿐이다
    ]
    have = {lane: set() for lane in seniors.LANES} | {"자격증": {"SQLD"}}
    out = seniors.this_term(rows, 5, have, lambda it: it["lane"] == "교과")
    assert out["reached"] == 2
    assert [(c["name"], c["count"], c["have"], c["takeable"]) for c in out["courses"]] == [
        ("운영체제", 2, False, True),
        ("알고리즘", 1, False, True),
    ]
    assert out["courses"][1]["source"] == {"id": 2, "index": 0}
    assert [(a["lane"], a["name"], a["have"], a["takeable"]) for a in out["activities"]] == [
        ("자격증", "SQLD", True, False)
    ]


def test_전에_숨겨_둔_진로는_비워서_보여주고_다시_저장할_때까지_숨긴다():
    job = {"company": "가상회사", "role": "앱 개발자", "links": []}
    old = {"outcome": "취업", "career": job, "show": {"outcome": True, "company": False, "role": True}}
    assert seniors.editable_settings(old) == ("취업", {"role": "앱 개발자", "links": []})
    old["show"]["outcome"] = False
    assert seniors.editable_settings(old) == ("재학 중", {})
    assert seniors.editable_settings(None) == ("재학 중", {})


def test_취업현황은_진로를_알려_준_선배만_센다():
    def row(outcome, **career):
        return {"cohort": 2021, "outcome": outcome, "career": career, "show": {}, "year": 4, "term": 2}

    rows = [row("취업", role="앱 개발자", company="가상A"), row("취업", role="앱 개발자"), row("취업", role="기획자")]
    rows += [row("진학", major="인공지능"), row("재학 중")]
    out = seniors.careers(rows)
    assert out["answered"] == 4
    assert out["results"] == [
        {"label": "취업", "percent": 75},
        {"label": "진학", "percent": 25},
        {"label": "기타", "percent": 0},
    ]
    assert out["jobs"] == [{"label": "앱 개발자", "percent": 67}, {"label": "기획자", "percent": 33}]
    assert out["companies"] == [{"name": "가상A", "count": 1}]
    assert (out["company_shown"], out["company_hidden"]) == (1, 2)
    assert seniors.careers([])["answered"] == 0


# ---------- API ----------
def _publish(client, h, body=JOB):
    r = client.put("/api/seniors/me", headers=h, json=body)
    assert r.status_code == 200, r.text
    return r.json()


def test_공개하지_않으면_아무도_볼_수_없다(client):
    senior, junior = finish_confirmed(client, SENIOR), finish_confirmed(client, JUNIOR)
    empty = client.get("/api/seniors/ranking?scope=all", headers=junior).json()
    assert empty["items"] == []
    settings = client.get("/api/seniors/me", headers=senior).json()
    assert settings["public"] is False and settings["outcome"] == "재학 중"
    assert settings["show"] == {"grades": False, "chat": True}
    assert client.get("/api/seniors/1", headers=junior).status_code == 404
    assert client.get("/api/seniors/ranking").status_code == 401


def test_공개한_로드맵을_랭킹과_상세에서_보고_담는다(client):
    senior, junior = finish_confirmed(client, SENIOR), finish_confirmed(client, JUNIOR)
    activity = {"year": 4, "term": 2, "lane": "교외", "name": "하계 인턴십", "activity": "인턴십"}
    assert client.post("/api/roadmap/items", headers=senior, json=activity).status_code == 200
    assert client.get("/api/roadmap", headers=senior).json()["shared"] is False
    settings = _publish(client, senior)
    assert client.get("/api/roadmap", headers=senior).json()["shared"] is True
    assert settings["public"] is True and settings["career"]["company"] == "가상회사"
    # 추천으로 고를 수 있는 것은 지금 학기까지 한 것뿐이다 (후배는 3학년 2학기)
    later = client.get("/api/seniors/me", headers=junior).json()["candidates"]
    assert later and all((c["year"], c["term"]) <= (3, 2) for c in later)
    # 고른 추천과 조언 한 줄이 카드에 나온다
    picks = [c for c in settings["candidates"] if c["name"] == "하계 인턴십"]
    assert len(picks) == 1  # 4학년 2학기는 선배의 지금 학기다
    settings = _publish(client, senior, {**JOB, "career": {**JOB["career"], "picks": picks}})
    assert [p["name"] for p in settings["career"]["picks"]] == ["하계 인턴십"]

    ranking = client.get("/api/seniors/ranking?scope=all", headers=junior).json()
    [item] = ranking["items"]
    assert (item["cohort"], item["result"], item["job"]) == ("21학번", "취업", "앱 개발자")
    assert item["links"] == ["https://github.com/mock"]
    assert item["place"] == "가상회사" and item["tracks"] == ["웹공학트랙", "빅데이터트랙"]
    assert (item["word"], item["picks"]) == ("앱을 직접 출시해 보세요", ["하계 인턴십"])
    assert item["saves"] == 0 and item["mine"] is False
    assert ranking["ranked"] is False and len(item["published_at"]) == 10  # 저장이 하나도 없으면 순위가 없다
    assert item["activities"] == {"items": [{"lane": "교외", "name": "하계 인턴십"}], "more": 0}
    # 학번은 어디에도 나가지 않는다
    text = json.dumps(ranking, ensure_ascii=False)
    assert SENIOR not in text
    # 같은 학부지만 조합은 다르다
    assert len(client.get("/api/seniors/ranking?scope=division", headers=junior).json()["items"]) == 1
    assert client.get("/api/seniors/ranking?scope=combo", headers=junior).json()["items"] == []
    # 내 로드맵도 목록에 나오고, 내 것이라는 표시가 붙는다
    own = client.get("/api/seniors/ranking?scope=all", headers=senior).json()
    assert item["own"] is False and [i["own"] for i in own["items"]] == [True]

    detail = client.get(f"/api/seniors/{item['id']}", headers=junior).json()
    assert SENIOR not in json.dumps(detail)
    assert detail["missing"] == sum(t["missing"] for t in detail["terms"]) > 0
    assert [t["current"] for t in detail["terms"]].count(True) == 1
    assert all(it["grade"] is None for t in detail["terms"] for it in t["items"])  # 성적은 공개하지 않았다
    # 담을 거리는 담을 수 있는 것만 센다. 교양처럼 담을 수 없는 것은 없는 항목에만 들어간다
    assert detail["takeable"] == sum(t["takeable"] for t in detail["terms"])
    assert 0 < detail["takeable"] < detail["missing"]
    assert detail["me"] == {"year": 3, "term": 2}
    items = {(it["name"]): (t, it) for t in detail["terms"] for it in t["items"]}
    # 교양은 편성표에 없어 담을 수 없다
    assert not any(it["takeable"] for t, it in items.values() if it["tag"] == "교양")

    # 교외 활동을 담고 되돌린다
    term, it = items["하계 인턴십"]
    assert it["have"] is False and it["takeable"] is True
    taken = client.post(
        f"/api/seniors/{item['id']}/take", headers=junior, json={"year": 4, "term": 2, "index": it["index"]}
    ).json()
    assert (taken["year"], taken["term"]) == (4, 2) and taken["undo"]["name"] == "하계 인턴십"
    after = client.get(f"/api/seniors/{item['id']}", headers=junior).json()
    assert after["missing"] == detail["missing"] - 1
    assert client.post("/api/roadmap/items/remove", headers=junior, json=taken["undo"]).status_code == 200
    assert client.get(f"/api/seniors/{item['id']}", headers=junior).json()["missing"] == detail["missing"]

    # 지난 학기의 선배 과목은 다음 학기로 옮겨 담는다 (내 트랙이 아니면 자유선택으로 들어간다)
    term, course = items["웹서버프로그래밍"]
    assert (term["year"], term["term"]) == (3, 1) and course["takeable"] is True
    plan = [t for y in client.get("/api/roadmap", headers=junior).json()["years"] for t in y["terms"]][6]
    for planned in reversed([i for i in plan["items"] if i["removable"] and i["credits"]][:2]):
        body = {"year": 4, "term": 1, "index": planned["plan_index"], "name": planned["name"]}
        assert client.post("/api/roadmap/items/remove", headers=junior, json=body).status_code == 200
    r = client.post(
        f"/api/seniors/{item['id']}/take", headers=junior, json={"year": 3, "term": 1, "index": course["index"]}
    )
    assert r.status_code == 200, r.text
    assert (r.json()["year"], r.json()["term"]) == (4, 1)


def test_이번_학기에_같은_조합_선배가_한_것을_보고_담는다(client):
    senior, junior = finish_confirmed(client, SENIOR), finish_confirmed(client, JUNIOR)
    activity = {"year": 4, "term": 2, "lane": "자격증", "name": "정보처리기사"}
    assert client.post("/api/roadmap/items", headers=senior, json=activity).status_code == 200
    empty = client.get("/api/seniors/term", headers=junior).json()
    assert (empty["count"], empty["track1_count"], empty["courses"]) == (0, 0, [])
    assert (empty["year"], empty["term"]) == (3, 2)  # 지금 내 학기
    assert [(t["year"], t["term"]) for t in empty["terms"]] == [(3, 1), (3, 2), (4, 1), (4, 2)]

    _publish(client, senior)
    # 조합도 1트랙도 다르면 세지 않는다
    assert client.get("/api/seniors/term", headers=junior).json()["count"] == 0
    assert client.get("/api/seniors/term?group=track1", headers=junior).json()["count"] == 0
    # 1트랙만 같게 맞추면 같은 1트랙 선배로 잡힌다
    store.upsert_student(
        load()[JUNIOR].model_copy(update={"program": Program(track1="eng-4910", track2="eng-4903", status="confirmed")})
    )
    combo = client.get("/api/seniors/term", headers=junior).json()
    assert (combo["count"], combo["track1_count"]) == (0, 1)
    same = client.get("/api/seniors/term?group=track1&year=4&term=2", headers=junior).json()
    assert (same["count"], same["reached"], same["answered"]) == (1, 1, 1) and same["tracks"] == ["웹공학트랙"]
    # 조합까지 같으면 같은 조합 선배로 잡힌다
    store.upsert_student(
        load()[JUNIOR].model_copy(update={"program": Program(track1="eng-4896", track2="eng-4910", status="confirmed")})
    )
    out = client.get("/api/seniors/term?year=4&term=2", headers=junior).json()
    assert out["count"] == 1 and SENIOR not in json.dumps(out)
    cert = next(a for a in out["activities"] if a["name"] == "정보처리기사")
    assert (cert["lane"], cert["count"], cert["have"], cert["takeable"]) == ("자격증", 1, False, True)
    taken = client.post(
        f"/api/seniors/{cert['source']['id']}/take",
        headers=junior,
        json={"year": 4, "term": 2, "index": cert["source"]["index"]},
    )
    assert taken.status_code == 200, taken.text
    after = client.get("/api/seniors/term?year=4&term=2", headers=junior).json()
    assert next(a for a in after["activities"] if a["name"] == "정보처리기사")["have"] is True
    # 처음 보이는 네 학기에 없는 학기도 볼 수 있다
    early = client.get("/api/seniors/term?year=1&term=1", headers=junior).json()
    assert (early["year"], early["term"]) == (1, 1) and early["terms"][0] == {"year": 1, "term": 1}
    # 내 로드맵은 세지 않는다
    assert client.get("/api/seniors/term", headers=senior).json()["count"] == 0


def test_저장과_비공개(client):
    senior, junior = finish_confirmed(client, SENIOR), finish_confirmed(client, JUNIOR)
    _publish(client, senior)
    shared_id = client.get("/api/seniors/ranking?scope=all", headers=junior).json()["items"][0]["id"]
    assert client.get("/api/seniors/ranking?scope=all", headers=junior).json()["items"][0]["saved"] is False
    assert client.put(f"/api/seniors/{shared_id}/saved", headers=junior, json={"on": True}).json()["saved_count"] == 1
    # 내 로드맵은 저장할 수 없다
    assert client.put(f"/api/seniors/{shared_id}/saved", headers=senior, json={"on": True}).status_code == 409

    [saved] = client.get("/api/seniors/saved", headers=junior).json()["items"]
    assert saved["id"] == shared_id and saved["takeable"] > 0 and saved["saved_at"]
    item = client.get("/api/seniors/ranking?scope=all", headers=junior).json()["items"][0]
    assert item["saves"] == 1 and item["saved"] is True
    assert client.get("/api/seniors/ranking?scope=all", headers=junior).json()["ranked"] is True

    # 성적을 켜면 지난 학기 과목에 성적이 붙는다
    _publish(client, senior, {**JOB, "show": {**JOB["show"], "grades": True}})
    detail = client.get(f"/api/seniors/{shared_id}", headers=junior).json()
    assert any(it["grade"] for t in detail["terms"] for it in t["items"])

    # 공개를 끄면 랭킹, 저장함, 상세에서 사라지고 저장도 지워진다
    _publish(client, senior, {**JOB, "public": False})
    assert client.get("/api/seniors/ranking?scope=all", headers=junior).json()["items"] == []
    assert client.get("/api/seniors/saved", headers=junior).json()["items"] == []
    assert client.get(f"/api/seniors/{shared_id}", headers=junior).status_code == 404
    # 다시 켜도 지난 저장은 돌아오지 않는다
    _publish(client, senior)
    assert client.get(f"/api/seniors/{shared_id}", headers=junior).json()["saved_count"] == 0


def test_공개한_로드맵은_계획을_바꾸면_따라_바뀐다(client):
    senior, junior = finish_confirmed(client, SENIOR), finish_confirmed(client, JUNIOR)
    _publish(client, senior)
    shared_id = client.get("/api/seniors/ranking?scope=all", headers=junior).json()["items"][0]["id"]
    before = client.get(f"/api/seniors/{shared_id}", headers=junior).json()
    body = {"year": 4, "term": 2, "lane": "자격증", "name": "정보처리기사"}
    assert client.post("/api/roadmap/items", headers=senior, json=body).status_code == 200
    after = client.get(f"/api/seniors/{shared_id}", headers=junior).json()
    assert after["missing"] == before["missing"] + 1
    last = after["terms"][-1]
    assert (last["year"], last["term"]) == (4, 2) and any(it["name"] == "정보처리기사" for it in last["items"])
    # 열 수 없는 링크는 저장하지 않는다
    bad = {**JOB, "career": {**JOB["career"], "links": ["javascript:alert(1)"]}}
    assert client.put("/api/seniors/me", headers=senior, json=bad).status_code == 422
    # 직무를 비운 채로는 공개할 수 없다. 공개하지 않으면 저장된다
    blank = {**JOB, "career": {"company": "가상회사"}}
    r = client.put("/api/seniors/me", headers=senior, json=blank)
    assert r.status_code == 422 and r.json()["detail"] == "직무를 적어 주세요."
    r = client.put("/api/seniors/me", headers=senior, json={**JOB, "outcome": "진학", "career": {}})
    assert r.json()["detail"] == "전공을 적어 주세요."
    # 진로 칸은 고른 진로에 맞는 것만 남긴다
    settings = _publish(client, senior, {**JOB, "outcome": "재학 중"})
    assert settings["career"] == {
        "company": None,
        "role": None,
        "links": ["https://github.com/mock"],  # 링크는 어떤 진로든 남는다
        "school": None,
        "major": None,
        "note": None,
        "word": "앱을 직접 출시해 보세요",
        "picks": [],
    }
    # 조언 한 줄 없이는 공개할 수 없다
    r = client.put("/api/seniors/me", headers=senior, json={**JOB, "career": {**JOB["career"], "word": " "}})
    assert r.status_code == 422 and r.json()["detail"] == "조언 한 줄을 적어 주세요."
    assert client.get(f"/api/seniors/{shared_id}", headers=junior).json()["job"] == "4학년 2학기"


def _share(sid, days, tracks=("eng-4910", "eng-4896"), saved_by=(), data=None):
    """가상 선배 하나가 days일째에 공개한 로드맵. 번호를 돌려준다."""
    at = datetime(2026, 12, 1, tzinfo=seniors.KST) + timedelta(days=days)
    with store.engine.begin() as conn:
        who = {"id": sid, "admission_unit_id": "u-other", "cohort": 2021, "year": 4, "created_at": at}
        who |= {"program_type": "tracks", "program_status": "confirmed", "track1_id": tracks[0], "track2_id": tracks[1]}
        conn.execute(insert(db.student).values(who))
        row = {"student_id": sid, "public": True, "outcome": "재학 중", "career": {}, "show": {}, "year": 4, "term": 2}
        row |= {"data": {"terms": [], **(data or {})}, "published_at": at, "updated_at": at}
        shared_id = conn.execute(insert(db.shared_roadmap).values(row).returning(db.shared_roadmap.c.id)).scalar_one()
        for saver in saved_by:
            conn.execute(insert(db.roadmap_save).values(student_id=saver, shared_id=shared_id, created_at=at))
    return shared_id


def _ranking(client, h, query):
    return client.get(f"/api/seniors/ranking?{query}", headers=h).json()


def test_랭킹은_저장순과_최신순으로_세운다(client):
    h = finish_confirmed(client, JUNIOR)
    a, b, c = _share("s-a", 2), _share("s-b", 1), _share("s-c", 0)
    # 아무도 저장하지 않았으면 순위 없이 최근에 공개한 순이다
    view = _ranking(client, h, "scope=all")
    assert view["ranked"] is False and [i["id"] for i in view["items"]] == [a, b, c]
    d = _share("s-d", 3, saved_by=("s-a", "s-b"))
    with store.engine.begin() as conn:
        at = datetime(2026, 12, 9, tzinfo=seniors.KST)
        conn.execute(insert(db.roadmap_save).values(student_id="s-b", shared_id=a, created_at=at))
    view = _ranking(client, h, "scope=all")
    # 저장 수가 같으면(b와 c) 먼저 공개한 순이다
    assert view["ranked"] is True and view["next"] is None
    assert [(i["rank"], i["id"], i["saves"]) for i in view["items"]] == [(1, d, 2), (2, a, 1), (3, c, 0), (4, b, 0)]
    view = _ranking(client, h, "scope=all&sort=recent")
    assert view["ranked"] is False and [i["id"] for i in view["items"]] == [d, a, b, c]
    assert [i["saves"] for i in view["items"]] == [2, 1, 0, 0]


@pytest.mark.parametrize("sort", ["saves", "recent"])
def test_랭킹은_스무_개씩_빠짐없이_이어진다(client, sort):
    h = finish_confirmed(client, JUNIOR)
    # 공개한 때가 모두 같아도 쪽 사이에서 빠지거나 겹치지 않는다
    ids = {_share(f"s-{n:02}", 0, saved_by=(f"s-{n:02}",) if n % 3 == 0 else ()) for n in range(45)}
    pages, offset = [], 0
    while offset is not None:
        view = _ranking(client, h, f"scope=all&sort={sort}&offset={offset}")
        pages.append(view["items"])
        offset = view["next"]
    assert [len(p) for p in pages] == [20, 20, 5]
    assert [i["rank"] for p in pages for i in p] == list(range(1, 46))
    assert {i["id"] for p in pages for i in p} == ids
    assert _ranking(client, h, "scope=all&offset=100")["items"] == []


def test_내_조합_랭킹은_공개한_로드맵의_트랙을_본다(client):
    h = finish_confirmed(client, JUNIOR)
    mine = load()[JUNIOR].program
    one, two = mine.track1, mine.track2
    assert one and two
    same = {
        _share("s-a", 0, (one, two)),
        _share("s-b", 0, (two, one)),
        _share("s-c", 0, ("eng-4903", "eng-4910"), data={"tracks": [one, two]}),
    }
    _share("s-d", 0, (one, two), data={"tracks": [one, "eng-4903"]})  # 학생의 트랙은 같지만 공개한 조합이 다르다
    _share("s-e", 0, (one, None))
    _share("s-f", 0, (one, "eng-4903"))
    items = _ranking(client, h, "scope=combo")["items"]
    assert {i["id"] for i in items} == same and all(i["mine"] for i in items)
    assert [i["id"] for i in _ranking(client, h, "scope=all")["items"] if i["mine"]] == [i["id"] for i in items]
    assert _ranking(client, h, "scope=division")["items"] == []


def test_이번_학기와_취업현황은_견줄_선배만_센다(client):
    h = finish_confirmed(client, JUNIOR)
    _publish(client, h, {**JOB, "outcome": "재학 중", "career": {"word": "내 로드맵"}})  # 나는 세지 않는다
    mine = load()[JUNIOR].program
    one, two, other = mine.track1, mine.track2, "eng-4903"
    _share("s-a", 0, (one, two))
    _share("s-b", 0, (two, one))
    _share("s-c", 0, (one, other))
    _share("s-d", 0, (other, one))
    _share("s-e", 0, (two, None))
    _share("s-f", 0, (one, two), data={"tracks": [other, two]})  # 공개한 조합이 학생의 트랙보다 앞선다
    _share("s-g", 0, (other, None))

    def count(path):
        return client.get(f"/api/seniors/{path}", headers=h).json()["count"]

    view = client.get("/api/seniors/term?group=combo", headers=h).json()
    # 이번 학기의 같은 1트랙은 1트랙끼리만 견준다 (a, c)
    assert (view["count"], view["track1_count"]) == (2, 2)
    assert count("term?group=track1") == 2
    # 취업현황은 그 트랙을 1트랙이든 2트랙이든 하는 선배를 센다
    assert [count(f"careers?group={g}") for g in ("combo", "track1", "track2")] == [2, 4, 4]
