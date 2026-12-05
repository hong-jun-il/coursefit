"""선배 로드맵: 공개 내용, 견주기, 랭킹, 담기. 학생은 모두 가상이다 (tests/fixtures/students.json)."""

import json
from datetime import datetime, timedelta

import pytest
from fastapi.testclient import TestClient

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
    "career": {"company": "가상회사", "role": "앱 개발자", "industry": "핀테크"},
    "show": {"outcome": True, "company": False, "role": True, "grades": False},
}


@pytest.fixture
def client():
    store.reset()
    return TestClient(app)


# ---------- 규칙 ----------
def test_카드는_학생이_켠_것만_보여준다():
    job = {"company": "가상회사", "role": "앱 개발자", "industry": "핀테크"}
    on = {"outcome": True, "company": True, "role": True}
    assert seniors.card(2021, "취업", job, on, 4, 2) == {
        "cohort": "21학번",
        "who": "21학번 선배",
        "badge": "취업",
        "company_shown": True,
        "lines": ["가상회사", "앱 개발자"],
    }
    # 기업명을 끄면 업종만 보인다
    assert seniors.card(2021, "취업", job, {**on, "company": False}, 4, 2)["lines"] == ["핀테크", "앱 개발자"]
    # 결과를 끄면 배지도 진로도 없다
    hidden = seniors.card(2021, "취업", job, {**on, "outcome": False}, 4, 2)
    assert hidden["badge"] is None and hidden["lines"] == []
    school = {"school": "한성대학교 대학원", "major": "인공지능"}
    assert seniors.card(2024, "진학", school, {**on, "role": False}, 4, 2)["lines"] == ["한성대학교 대학원"]
    assert seniors.card(2024, "재학 중", {}, on, 3, 2)["lines"] == ["3학년 2학기 재학 중"]
    assert seniors.card(2024, "기타", {}, on, 4, 2) == {
        "cohort": "24학번",
        "who": "24학번 선배",
        "badge": "기타",
        "company_shown": False,
        "lines": [],
    }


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


def test_랭킹은_이번_주_저장_수로_세우고_지난주와_견준다():
    monday = datetime(2026, 11, 30, 0, 0, tzinfo=seniors.KST)
    now = monday + timedelta(days=3)
    old = monday - timedelta(days=20)
    rows = [{"id": i, "published_at": old} for i in (1, 2, 3)] + [
        {"id": 4, "published_at": monday + timedelta(hours=1)}
    ]
    saves = [
        (1, monday - timedelta(days=2)),  # 지난주: 1이 1위
        (1, monday - timedelta(days=3)),
        (2, monday - timedelta(days=1)),
        (3, monday + timedelta(days=1)),  # 이번 주: 3이 2번, 2가 1번
        (3, monday + timedelta(days=2)),
        (2, monday + timedelta(days=1)),
    ]
    out = {r["id"]: r for r in seniors.ranking(rows, saves, now)}
    assert [r["id"] for r in seniors.ranking(rows, saves, now)] == [3, 2, 1, 4]
    assert out[3]["saves"] == 2 and out[3]["change"] == {"kind": "up", "by": 2}
    assert out[1]["change"] == {"kind": "down", "by": 2}
    assert out[2]["change"] == {"kind": "same", "by": 0}
    assert out[4]["change"] == {"kind": "new"}
    assert seniors.week_label(seniors.week_start(now)) == {"month": 11, "week": 5}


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


# ---------- API ----------
def _publish(client, h, body=JOB):
    r = client.put("/api/seniors/me", headers=h, json=body)
    assert r.status_code == 200, r.text
    return r.json()


def test_공개하지_않으면_아무도_볼_수_없다(client):
    senior, junior = finish_confirmed(client, SENIOR), finish_confirmed(client, JUNIOR)
    empty = client.get("/api/seniors/ranking?scope=all", headers=junior).json()
    assert empty["items"] == [] and empty["me"] == {"public": False, "combo_rank": None}
    settings = client.get("/api/seniors/me", headers=senior).json()
    assert settings["public"] is False and settings["outcome"] == "재학 중" and settings["show"]["grades"] is False
    assert client.get("/api/seniors/1", headers=junior).status_code == 404
    assert client.get("/api/seniors/ranking").status_code == 401


def test_공개한_로드맵을_랭킹과_상세에서_보고_담는다(client):
    senior, junior = finish_confirmed(client, SENIOR), finish_confirmed(client, JUNIOR)
    activity = {"year": 4, "term": 2, "lane": "교외", "name": "하계 인턴십", "activity": "인턴십"}
    assert client.post("/api/roadmap/items", headers=senior, json=activity).status_code == 200
    settings = _publish(client, senior)
    assert settings["public"] is True and settings["career"]["company"] == "가상회사"

    ranking = client.get("/api/seniors/ranking?scope=all", headers=junior).json()
    [item] = ranking["items"]
    assert (item["who"], item["badge"], item["lines"]) == ("21학번 선배", "취업", ["핀테크", "앱 개발자"])
    assert item["company_shown"] is False and item["tracks"] == ["웹공학트랙", "빅데이터트랙"]
    assert item["change"] == {"kind": "new"} and item["saves"] == 0 and item["mine"] is False
    assert item["activities"] == {"items": [{"lane": "교외", "name": "하계 인턴십"}], "more": 0}
    assert 0 < item["similarity"] < 100
    # 학번과 끈 기업명은 어디에도 나가지 않는다
    text = json.dumps(ranking, ensure_ascii=False)
    assert SENIOR not in text and "가상회사" not in text
    # 같은 학부지만 조합은 다르다
    assert len(client.get("/api/seniors/ranking?scope=division", headers=junior).json()["items"]) == 1
    assert client.get("/api/seniors/ranking?scope=combo", headers=junior).json()["items"] == []
    # 내 로드맵은 목록에 나오지 않는다
    own = client.get("/api/seniors/ranking?scope=all", headers=senior).json()
    assert own["items"] == [] and own["me"] == {"public": True, "combo_rank": 1}

    detail = client.get(f"/api/seniors/{item['id']}", headers=junior).json()
    assert SENIOR not in json.dumps(detail)
    assert detail["missing"] == sum(t["missing"] for t in detail["terms"]) > 0
    assert [t["current"] for t in detail["terms"]].count(True) == 1
    assert all(it["grade"] is None for t in detail["terms"] for it in t["items"])  # 성적은 공개하지 않았다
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


def test_저장과_좋아요와_비공개(client):
    senior, junior = finish_confirmed(client, SENIOR), finish_confirmed(client, JUNIOR)
    _publish(client, senior)
    shared_id = client.get("/api/seniors/ranking?scope=all", headers=junior).json()["items"][0]["id"]
    assert client.put(f"/api/seniors/{shared_id}/saved", headers=junior, json={"on": True}).json()["saved_count"] == 1
    liked = client.put(f"/api/seniors/{shared_id}/liked", headers=junior, json={"on": True}).json()
    assert liked["liked"] is True and liked["liked_count"] == 1 and liked["saved"] is True
    # 내 로드맵은 저장할 수 없다
    assert client.put(f"/api/seniors/{shared_id}/saved", headers=senior, json={"on": True}).status_code == 409

    [saved] = client.get("/api/seniors/saved", headers=junior).json()["items"]
    assert saved["id"] == shared_id and saved["missing"] > 0 and saved["saved_at"]
    item = client.get("/api/seniors/ranking?scope=all", headers=junior).json()["items"][0]
    assert item["saves"] == 1

    # 성적을 켜면 지난 학기 과목에 성적이 붙는다
    _publish(client, senior, {**JOB, "show": {**JOB["show"], "grades": True}})
    detail = client.get(f"/api/seniors/{shared_id}", headers=junior).json()
    assert any(it["grade"] for t in detail["terms"] for it in t["items"])

    # 공개를 끄면 랭킹, 저장함, 상세에서 사라지고 저장과 좋아요도 지워진다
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
    # 진로 칸은 고른 진로에 맞는 것만 남긴다
    settings = _publish(client, senior, {**JOB, "outcome": "재학 중"})
    assert settings["career"] == {
        "company": None,
        "role": None,
        "industry": None,
        "school": None,
        "major": None,
        "note": None,
    }
    assert client.get(f"/api/seniors/{shared_id}", headers=junior).json()["lines"] == ["4학년 2학기 재학 중"]
