"""스토리북이 쓰는 화면 데이터 예시(coursefit-fe/src/stories/fixtures/api.json)를 다시 만든다.

    uv run pytest tests/dump_story_fixtures.py

이름이 test_로 시작하지 않아 평소 테스트에는 끼지 않는다. 테스트 DB에 가상 학생과 가상 선배·커뮤니티 글을 넣고,
화면이 부르는 API의 응답을 그대로 받아 적는다. 모두 가상 데이터이고 실제 학생 정보는 없다.
응답 모양이 바뀌면 이 파일을 다시 돌려 스토리의 데이터도 맞춘다.
"""

import json
import sys
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any

from fastapi.testclient import TestClient

from app import chat, notices
from app.main import app
from app.rules import programs
from app.store import store
from tests.students import sign_in
from tests.test_api import finish_confirmed, login, step, take_test
from tests.test_home_feeds import LIST_HTML

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import mock_seniors  # noqa: E402
import seed_demo  # noqa: E402

OUT = Path(__file__).resolve().parents[2] / "coursefit-fe" / "src" / "stories" / "fixtures" / "api.json"


def _programs(now: datetime) -> list[dict[str, Any]]:
    """가상의 비교과 프로그램. 신청 기간은 지금을 기준으로 잡아 목록이 비지 않게 한다."""

    def at(days: int, hour: int = 18) -> str:
        return (now + timedelta(days=days)).replace(hour=hour, minute=0, second=0, microsecond=0).isoformat()

    rows = [
        (1, "자기소개서 특강", "진로취업지원팀", 30, 0, 3, "진로·취업", "특강"),
        (2, "AI 시대의 지식재산권 쟁점", "교육혁신처", 10, 2, 5, "학습역량", "특강"),
        (3, "교내 해커톤", "컴퓨터공학부", 50, 12, 20, "전공역량", "경진대회"),
        (4, "학습컨설팅", "교수학습지원센터", 20, 6, None, "학습역량", "상담"),
        (5, "오픈소스 기여 프로그램", "SW중심대학사업단", 40, 9, 30, "전공역량", "프로젝트"),
        (6, "글로벌 버디 프로그램", "국제교류원", 30, 15, 40, "글로벌", "교류"),
    ]
    return [
        {
            "id": pid,
            "title": title,
            "url": f"https://example.test/programs/{pid}",
            "institution": institution,
            "department": institution,
            "category": category,
            "subcategory": sub,
            "points": points,
            "apply_start": at(-10, 9),
            "apply_end": at(due, 23),
            "run_start": at(run, 13) if run is not None else None,
            "run_end": at(run, 15) if run is not None else None,
            "hashtags": ["가상", category],
        }
        for pid, title, institution, points, due, run, category, sub in rows
    ]


def _talk(room: int, student_id: str, *lines: tuple[str, str]) -> None:
    """채팅방에서 주고받은 말을 넣는다. "me"는 student_id가, "other"는 상대가 한 말이다."""
    other_id = chat.room(room, student_id)["other_id"]
    for i, (who, text) in enumerate(lines):
        chat.send(room, student_id if who == "me" else other_id, f"story-{i}", text)


def test_dump(monkeypatch) -> None:
    store.reset()
    mock_seniors.add()
    seed_demo.add()
    store.sync_programs(_programs(datetime.now(programs.KST)))
    monkeypatch.setattr(notices.NoticeBoard, "_fetch", lambda self, category, query: LIST_HTML)
    monkeypatch.setattr(notices, "board", notices.NoticeBoard())
    client = TestClient(app)
    out: dict[str, dict[str, Any]] = {}

    def recorder(name: str, headers: dict[str, str]):
        book = out.setdefault(name, {})

        def call(path: str, method: str = "GET", body: Any = None, key: str | None = None) -> Any:
            r = client.request(method, f"/api{path}", headers=headers, json=body)
            assert r.status_code == 200, (path, r.status_code, r.text[:200])
            book[key or f"{method} {path}"] = r.json()
            return r.json()

        return call

    # ---------- 3학년 2학기, 모바일소프트웨어 × 빅데이터 (트랙 확정) ----------
    h = finish_confirmed(client, "2471002")
    get = recorder("confirmed", h)
    client.put("/api/programs/3/saved", headers=h, json={"saved": True})
    get("/auth/demo")
    get("/me")
    get("/onboarding/state")
    get("/home")
    view = get("/roadmap")
    rid = view["id"]
    out["confirmed"][f"GET /roadmap?id={rid}"] = view
    for tab in ("course", "program", "certificate", "recognition"):
        get(f"/roadmap/add-options?roadmap_id={rid}&year=4&term=1&tab={tab}&q=")
    get("/roadmap/md-options")
    get("/roadmap/track-change")
    get("/roadmap/track-change/units")
    get("/graduation/simulate", "POST", {"type": "conv1", "track1": "eng-4889", "track2": "eng-4910"})
    for name in ("open", "closing", "saved"):
        get(f"/programs?filter={name}")
    get("/programs/1")
    get("/notices?category=all&q=")
    for scope in ("combo", "division", "all"):
        ranking = get(f"/seniors/ranking?scope={scope}")
    for group in ("combo", "track1"):
        get(f"/seniors/term?group={group}")
    for group in ("combo", "track1", "track2"):
        get(f"/seniors/careers?group={group}")
    senior = ranking["items"][0]["id"]
    client.put(f"/api/seniors/{senior}/saved", headers=h, json={"on": True})
    get("/seniors/saved")
    get(f"/seniors/{senior}")
    get("/seniors/me")
    get("/community/tracks")
    get("/community/me")
    feed = get("/community/posts?")
    post = feed["items"][0]["id"]
    get(f"/community/posts/{post}")
    # 내 글 화면이 비지 않게 글 하나를 쓰고, 남의 글에 댓글과 좋아요를 남긴다
    mine = client.post(
        "/api/community/posts",
        headers=h,
        json={
            "track_id": "eng-4889",
            "title": "캡스톤 팀원 구해요",
            "body": "모바일 앱 주제로 같이 할 분 찾아요.",
            "anonymous": False,
        },
    )
    assert mine.status_code == 200, mine.text
    client.post(f"/api/community/posts/{post}/comments", headers=h, json={"body": "저도 궁금해요.", "anonymous": False})
    client.put(f"/api/community/posts/{post}/like", headers=h, json={"on": True})
    get(f"/community/posts/{mine.json()['id']}")
    client.put(f"/api/community/posts/{post}/bookmark", headers=h, json={"on": True})
    for tab in ("written", "commented", "liked", "bookmarked"):
        get(f"/community/mine?tab={tab}")
    # 선배 둘에게 말을 걸었고, 내 로드맵을 본 후배 하나도 말을 걸어 왔다
    rooms = [
        client.post("/api/chat/rooms", headers=h, json={"shared_id": row["id"]}).json()["id"]
        for row in ranking["items"][:2]
    ]
    career = {"word": "학기마다 하나씩 만들어 보세요"}
    share = {"public": True, "outcome": "재학 중", "career": career, "show": {"grades": False, "chat": True}}
    assert client.put("/api/seniors/me", headers=h, json=share).status_code == 200
    rooms.append(chat.open_room("2471002", f"{mock_seniors.PREFIX}10"))
    _talk(
        rooms[2],
        "2471002",
        ("other", "안녕하세요. 2학년 겨울방학에는 뭘 하셨는지 궁금해요."),
        ("me", "앱을 하나 만들어서 스토어에 올려 봤어요."),
        ("other", "저도 해 볼게요. 고맙습니다!"),
    )
    _talk(
        rooms[1],
        "2471002",
        ("me", "포트폴리오에 수업 과제도 넣으셨나요?"),
        ("other", "네, 캡스톤 하나랑 과제 두 개를 넣었어요."),
        ("me", "저도 과제부터 정리해 볼게요."),
    )
    _talk(
        rooms[0],
        "2471002",
        ("me", "안녕하세요! 로드맵 잘 봤어요.\n공모전은 언제 처음 나가셨어요?"),
        ("other", "3학년 여름방학이요."),
        ("other", "그때 만든 걸 졸업할 때까지 계속 고쳤어요."),
        ("me", "팀은 어떻게 구하셨어요?"),
        ("other", "학부 게시판에 올라온 모집 글을 보고 들어갔어요."),
    )
    get("/chat/me")
    out["confirmed"]["GET /chat/me"]["live"] = False  # 스토리북에는 웹소켓을 받을 서버가 없다
    get("/chat/rooms")
    for room in rooms:
        get(f"/chat/rooms/{room}")
    # 스토리가 주소에 넣을 번호
    out["confirmed"]["ids"] = {
        "roadmap": rid,
        "program": 1,
        "senior": senior,
        "post": post,
        "my_post": mine.json()["id"],
        "chat": rooms[0],
        "junior_chat": rooms[2],
    }

    # ---------- 새내기: 온보딩 단계마다의 상태와 화면 데이터 ----------
    h, state = login(client, "2771003")
    get = recorder("freshman", h)
    book = out["freshman"]

    def snapshot(name: str) -> None:
        """그 단계에 들어섰을 때의 상태와 단계 화면 데이터."""
        book[f"{name}: GET /onboarding/state"] = client.get("/api/onboarding/state", headers=h).json()
        get(f"/onboarding/steps/{name}")

    get("/me")
    snapshot("rules")
    step(client, h, "rules", {"way": "test"})
    snapshot("test")
    take_test(client, h, {5: 2, 11: 2, 2: 2, 8: 1})
    book["test-done: GET /onboarding/steps/test"] = client.get("/api/onboarding/steps/test", headers=h).json()
    snapshot("track1")
    step(client, h, "track1", {"unit_id": "sclscn-5330"})
    snapshot("direction")
    step(client, h, "direction", {"direction": "mix"})
    snapshot("track2")
    picks = [u["id"] for u in book["GET /onboarding/steps/track2"]["groups"]["mix"][:2]]
    step(client, h, "track2", {"unit_ids": picks})
    # 트랙을 정하기 전이라 탐색 로드맵과 조합 홈이 나온다
    get("/home")
    get("/roadmap")
    get("/onboarding/state")
    get("/chat/me")

    # ---------- 새내기가 하고 싶은 일로 트랙을 찾을 때 (직군 → 하는 일 → 1트랙 → 2트랙) ----------
    hc = sign_in("2771003")
    client.post("/api/onboarding/consent", headers=hc)
    get = recorder("freshman_career", hc)
    book = out["freshman_career"]
    get("/me")
    steps: tuple[tuple[str, dict[str, Any]], ...] = (
        ("rules", {"way": "career"}),
        ("career", {"field": "business"}),
        ("job", {"job": "marketing"}),
        ("track1", {"unit_id": "sclscn-5330"}),
        ("track2", {}),
    )
    for name, answer in steps:
        book[f"{name}: GET /onboarding/state"] = client.get("/api/onboarding/state", headers=hc).json()
        get(f"/onboarding/steps/{name}")
        if answer:
            step(client, hc, name, answer)
    get("/tracks/sclscn-5330")

    # ---------- 트랙 확정 갈래의 온보딩 단계 (요약 → 초안) ----------
    h2 = sign_in("2171001")
    client.post("/api/onboarding/consent", headers=h2)
    get = recorder("onboarding_confirmed", h2)
    book = out["onboarding_confirmed"]
    get("/me")
    for name, body in (("summary", None), ("draft", None)):
        book[f"{name}: GET /onboarding/state"] = client.get("/api/onboarding/state", headers=h2).json()
        get(f"/onboarding/steps/{name}")
        if name != "draft":
            step(client, h2, name, body)

    # ---------- 1학년을 마친 학생: 이수내역 분석 → 1트랙 → 2트랙 → 초안 ----------
    h3, _ = login(client, "2671004")
    get = recorder("first_year_done", h3)
    book = out["first_year_done"]
    get("/me")
    flow: tuple[tuple[str, dict[str, Any] | None], ...] = (
        ("analysis", None),
        ("track1", {"unit_id": "eng-4889"}),
        ("track2", {"unit_ids": ["eng-4896"]}),
        ("draft", None),
    )
    for name, body in flow:
        book[f"{name}: GET /onboarding/state"] = client.get("/api/onboarding/state", headers=h3).json()
        get(f"/onboarding/steps/{name}")
        if name != "draft":
            step(client, h3, name, body)

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n")
    print(f"wrote {OUT} ({sum(len(v) for v in out.values())} responses)")
