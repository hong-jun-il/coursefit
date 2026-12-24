"""스토리북이 쓰는 관리자 화면의 데이터 예시(coursefit-fe/src/stories/fixtures/admin.json)를 다시 만든다.

    uv run pytest tests/dump_admin_fixtures.py

이름이 test_로 시작하지 않아 평소 테스트에는 끼지 않는다. 테스트 DB에 가상 학생·강의·신고를 넣고,
화면이 부르는 API의 응답을 그대로 받아 적는다. 모두 가상 데이터다.
학생 화면의 예시는 tests/dump_story_fixtures.py가 만든다.
"""

import json
import sys
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any
from urllib.parse import quote

from fastapi.testclient import TestClient
from sqlalchemy import insert

from app import db, demo
from app.api.admin import demand
from app.catalog import CATEGORY_KO, get_catalog
from app.lectures import build
from app.store import KST, store
from tests.admins import enter
from tests.test_lectures import course, term

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import seed_admin_demo  # noqa: E402

OUT = Path(__file__).resolve().parents[2] / "coursefit-fe" / "src" / "stories" / "fixtures" / "admin.json"
CS, IT, BIG = "컴퓨터공학부", "IT공과대학", "eng-4896"
MAJORS = {"eng-4889": "V021", "eng-4896": "V022", "eng-4903": "V023", "eng-4910": "V024"}


def _lectures(semester: str) -> None:
    """컴퓨터공학부 네 트랙의 편성 과목을 그 학기에 연다. 과목 이름만 편성표의 것이고 분반과 시간은 가상이다."""
    half, days = int(semester[-1]), "월화수목금"
    majors = []
    for unit_id, code in MAJORS.items():
        rows = []
        for n, r in enumerate(c for c in get_catalog().unit_courses(unit_id) if c["semester"] == half and c["code"]):
            for k in range(1 + n % 4):
                at = 1 + (n + k) % 4 * 2
                night = k == 3
                when = f"{days[(n + k) % 5]}{10 if night else at}~{12 if night else at + 1}"
                rows.append(
                    course(
                        r["code"],
                        "N" if night else "ABC"[k],
                        kwamokname=r["name"],
                        isugubun=CATEGORY_KO[r["category"]],
                        hakjum=str(int(r["credits"] or 3)),
                        haknean=str(r["year"]),
                        juya="야" if night else "주" if k else "합",
                        classroom=f"공학관{101 + n}  {when}",
                        plan=f"{semester}{r['code']}{k}",
                    )
                )
        majors.append((code, get_catalog().units[unit_id]["name"], rows))
    store.sync_lectures(build(term(*majors, semester=semester), get_catalog()))


def _jobs(now: datetime) -> None:
    """성공, 확인 필요, 실패가 섞인 실행 기록."""
    emptied = "LecturesRejected: 강의가 있던 전공이 비었습니다.\n- 빅데이터트랙: 78개 → 0개\n- 웹공학트랙: 83개 → 0개"
    shrunk = (
        "2027-1: 분반 1489개 반영, 목록에서 빠진 8개, 읽지 못한 0개\n"
        "강의가 많이 줄어든 전공이 있습니다.\n- 패션마케팅트랙: 22개 → 14개 (8개 줄어듦)"
    )
    rows = [
        ("programs", 0, "12:00", "ok", "26건 반영, 상세 화면 1건을 새로 읽음, 오래된 0건을 지움", 16),
        ("lectures", 0, "06:30", "failed", emptied, 224),
        ("programs", 0, "05:00", "ok", "27건 반영, 상세 화면 0건을 새로 읽음, 오래된 0건을 지움", 14),
        ("photos", 0, "04:30", "ok", "사진 2장, 숨긴 글 0개를 지움", 1),
        ("programs", 1, "12:00", "ok", "27건 반영, 상세 화면 0건을 새로 읽음, 오래된 0건을 지움", 16),
        ("lectures", 1, "04:30", "ok", shrunk, 222),
        ("photos", 1, "04:30", "ok", "사진 3장, 숨긴 글 1개를 지움", 2),
        ("lectures", 2, "04:30", "blocked", "CrawlBlocked: 학교가 요청을 막았습니다. (HTTP 403)", 6),
        ("lectures", 3, "04:30", "ok", "2027-1: 분반 1497개 반영, 목록에서 빠진 0개, 읽지 못한 0개", 221),
    ]
    with store.engine.begin() as conn:
        for name, ago, clock, status, detail, seconds in rows:
            hour, minute = map(int, clock.split(":"))
            at = (now - timedelta(days=ago)).replace(hour=hour, minute=minute, second=0, microsecond=0)
            values = {"started_at": at, "finished_at": at + timedelta(seconds=seconds), "status": status}
            conn.execute(insert(db.job_run).values(name=name, slot=at.isoformat(), detail=detail, **values))


def test_dump(monkeypatch) -> None:
    monkeypatch.setattr(demo, "enabled", lambda: True)  # 가상 학생도 세게 한다
    monkeypatch.setattr(demand, "_next_term", lambda: "2027-1")
    store.reset()
    for semester in ("2026-1", "2026-2", "2027-1"):
        _lectures(semester)
    _jobs(datetime.now(KST))
    seed_admin_demo.add_reports(seed_admin_demo.add_students(seed_admin_demo.random.Random(20261221)))
    out: dict[str, dict[str, Any]] = {}

    def recorder(name: str, browser: TestClient):
        book = out.setdefault(name, {})

        def get(path: str) -> Any:
            r = browser.get(f"/api/admin{path}")
            assert r.status_code == 200, (path, r.status_code, r.text[:200])
            book[f"GET /admin{path}"] = r.json()
            return r.json()

        return get

    master = enter("all", email="haksa@example.com")
    for role, college, email in (("college", IT, "it@example.com"), ("community", None, "ops@example.com")):
        enter(role, college, email)
    seed_admin_demo.admin.invite(*seed_admin_demo.WAITING)
    get = recorder("all", master)
    get("/me")
    get("/units")
    get("/accounts")
    get("/graduation")
    get(f"/certification/{BIG}")
    get("/certification/crecon-2779")
    # 추천 과목은 저장한 것이 있는 학번과 비어 있는 학번을 함께 둔다
    url = f"/api/admin/curriculum/{BIG}"
    filled = master.get(f"{url}?cohort=2026").json()["by_curriculum"]
    for version, items in enumerate((filled, filled[:-1])):
        params = {"cohort": 2026, "version": version}
        assert master.put(url, params=params, json={"items": items}).status_code == 200
    get(f"/curriculum/{BIG}?cohort=2026")
    get(f"/curriculum/{BIG}?cohort=2027")
    get(f"/curriculum/{BIG}/history?cohort=2026")
    get(f"/demand?division={quote(CS)}")
    get(f"/stats/tracks?college={quote(IT)}")
    get(f"/stats/activities?college={quote(IT)}&mode=done")
    get(f"/stats/activities?college={quote(IT)}&mode=planned")
    get(f"/stats/activity?college={quote(IT)}&mode=done&kind={quote('교외')}&name={quote('공모전')}")
    for item in get("/reports?tab=pending")["items"]:
        detail = get(f"/reports/{item['kind']}/{item['id']}")
        for photo in detail["photos"]:  # 스토리에는 사진 파일이 없어 앱에 있는 그림으로 바꾼다
            photo["url"] = "/sangsangbugi.png"
    get("/reports?tab=done")
    get("/jobs")

    college = enter("college", IT, "it2@example.com")
    get = recorder("college", college)
    for path in ("/me", "/units", "/graduation", f"/certification/{BIG}", f"/curriculum/{BIG}?cohort=2026"):
        get(path)
    get("/demand")
    get("/stats/tracks")
    get("/stats/activities?mode=done")
    get = recorder("community", enter("community", None, "ops2@example.com"))
    get("/me")

    OUT.write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n")
    print(f"wrote {OUT} ({sum(len(v) for v in out.values())} responses)")
