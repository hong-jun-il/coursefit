"""관리자의 로그인, 계정, 역할마다 열 수 있는 화면."""

import re
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from app import admin, create_admin, db
from app.main import app
from app.store import store
from tests.admins import PASSWORD, enter

IT, DESIGN = "IT공과대학", "디자인대학"


@pytest.fixture(autouse=True)
def empty():
    store.reset()


def login(email: str, password: str = PASSWORD, browser: TestClient | None = None):
    return (browser or TestClient(app)).post("/api/admin/login", json={"email": email, "password": password})


def test_로그인해야_들어올_수_있고_로그아웃하면_풀린다():
    browser = enter()
    assert TestClient(app).get("/api/admin/me").status_code == 401
    me = browser.get("/api/admin/me").json()
    assert (me["name"], me["role"], me["reports"]) == ("학사운영팀", "all", 0)
    assert me["menus"] == ["graduation", "curriculum", "demand", "stats", "reports", "jobs", "accounts"]
    cookie = browser.cookies["hangil_admin"]
    assert browser.post("/api/admin/logout").json() == {"ok": True}
    assert browser.get("/api/admin/me").status_code == 401
    # 로그아웃한 값은 다시 보내도 쓸 수 없다
    assert TestClient(app, cookies={"hangil_admin": cookie}).get("/api/admin/me").status_code == 401


def test_학생의_세션으로는_관리자_화면에_들어올_수_없다():
    from tests.students import sign_in

    assert TestClient(app).get("/api/admin/me", headers=sign_in("2171001")).status_code == 401


def test_쿠키는_스크립트로_읽을_수_없고_다른_사이트의_요청에는_실리지_않는다():
    enter()
    cookie = login("ALL@example.com ").headers["set-cookie"]  # 대소문자와 빈칸은 가리지 않는다
    assert "HttpOnly" in cookie and "SameSite=strict" in cookie and "Path=/api/admin" in cookie
    assert "Secure" not in cookie  # 로컬의 http에서만 빠진다
    secure = TestClient(app).post(
        "/api/admin/login",
        json={"email": "all@example.com", "password": PASSWORD},
        headers={"X-Forwarded-Proto": "https, http"},  # 앞에 선 서버가 둘이면 둘 다 적힌다
    )
    assert "Secure" in secure.headers["set-cookie"]


def test_관리자_화면의_응답은_브라우저에_저장되지_않는다():
    browser = enter()
    for path in ("me", "accounts", "graduation", "reports", "stats/tracks", "stats/tracks.xlsx"):
        assert browser.get(f"/api/admin/{path}").headers["cache-control"] == "private, no-store", path


def test_비밀번호와_링크와_세션의_값은_DB에_그대로_남지_않는다():
    _, token = admin.invite("new@example.com", "community", None)
    browser = TestClient(app)
    browser.post("/api/admin/link/password", json={"token": token, "password": PASSWORD})
    _, waiting = admin.invite("wait@example.com", "community", None)
    session = browser.cookies["hangil_admin"]
    with store.engine.connect() as conn:
        rows = [str(dict(r)) for t in (db.admin_account, db.admin_session) for r in conn.execute(select(t)).mappings()]
    assert rows and not any(secret in row for row in rows for secret in (PASSWORD, token, waiting, session))


def test_어느_쪽이_틀렸는지_알려_주지_않고_여러_번_틀리면_잠시_막는다(monkeypatch):
    enter()
    for email in ("all@example.com", "nobody@example.com"):
        seen = [login(email, "틀린 비밀번호") for _ in range(6)]
        # 있는 이메일과 없는 이메일의 답이 똑같다
        assert [r.status_code for r in seen] == [401] * 5 + [429]
        assert seen[0].json()["detail"] == "아이디 또는 비밀번호가 맞지 않아요. 다시 입력해 주세요."
    assert login("all@example.com").status_code == 429  # 맞는 비밀번호도 막힌 동안에는 받지 않는다
    # 막힌 동안 더 시도해도 막힌 시간이 늘어나지 않는다
    real = admin._now
    monkeypatch.setattr(admin, "_now", lambda: real() + timedelta(minutes=9))
    assert login("all@example.com").status_code == 429
    monkeypatch.setattr(admin, "_now", lambda: real() + timedelta(minutes=11))
    assert login("all@example.com").status_code == 200


def test_한꺼번에_보내도_정한_횟수까지만_비밀번호를_견준다(monkeypatch):
    enter()
    tried = []
    real = admin.password_matches
    monkeypatch.setattr(admin, "password_matches", lambda *args: tried.append(1) or real(*args))
    with ThreadPoolExecutor(12) as pool:
        seen = list(pool.map(lambda n: login("all@example.com", f"틀린 비밀번호 {n}").status_code, range(12)))
    assert len(tried) == admin.MAX_FAILURES and sorted(seen) == [401] * 5 + [429] * 7


def test_비밀번호를_확인하는_요청이_몰리면_기다리게_하지_않고_돌려보낸다(monkeypatch):
    enter()
    monkeypatch.setattr(admin, "SEAT_WAIT", 0.0)
    _, token = admin.invite("new@example.com", "community", None)
    seats = [admin._seat() for _ in range(4)]
    for seat in seats:
        seat.__enter__()
    try:
        busy = login("all@example.com")
        assert (busy.status_code, busy.json()["detail"]) == (503, "로그인 요청이 많아요. 잠시 뒤에 다시 시도해 주세요.")
        body = {"token": token, "password": PASSWORD}
        assert TestClient(app).post("/api/admin/link/password", json=body).status_code == 503
        # 쓸 수 없는 링크는 자리를 기다리지 않고 바로 알려준다
        assert TestClient(app).post("/api/admin/link/password", json={**body, "token": "x"}).status_code == 404
    finally:
        for seat in seats:
            seat.__exit__(None, None, None)
    assert login("all@example.com").status_code == 200  # 돌려보낸 것은 틀린 횟수로 세지 않는다


def test_맞게_로그인하면_틀린_횟수를_다시_센다():
    enter()
    for _ in range(4):
        login("all@example.com", "틀린 비밀번호")
    assert login("all@example.com").status_code == 200
    assert login("all@example.com", "틀린 비밀번호").status_code == 401
    assert login("all@example.com").status_code == 200


def test_초대받은_사람이_비밀번호를_정하고_들어온다():
    master = enter()
    made = master.post("/api/admin/accounts", json={"email": "IT@example.com", "role": "college", "college": IT})
    assert made.status_code == 200, made.text
    token = made.json()["token"]
    waiting = master.get("/api/admin/accounts").json()["items"][1]
    assert (waiting["name"], waiting["email"], waiting["joined"], waiting["seen_at"]) == (
        IT,
        "it@example.com",
        False,
        None,
    )
    assert login("it@example.com", "").status_code == 401  # 비밀번호를 정하기 전에는 들어올 수 없다

    browser = TestClient(app)
    assert browser.post("/api/admin/link", json={"token": token}).json()["college"] == IT
    assert browser.post("/api/admin/link/password", json={"token": token, "password": "짧아요"}).status_code == 422
    assert browser.post("/api/admin/link/password", json={"token": token, "password": PASSWORD}).status_code == 200
    assert browser.get("/api/admin/me").json()["menus"] == ["graduation", "curriculum", "demand", "stats"]
    # 링크는 한 번만 쓸 수 있다
    assert browser.post("/api/admin/link", json={"token": token}).status_code == 404
    assert browser.post("/api/admin/link/password", json={"token": token, "password": PASSWORD}).status_code == 404
    assert master.get("/api/admin/accounts").json()["items"][1]["joined"] is True


def test_링크는_기한이_있고_새로_만들면_전의_것은_쓸_수_없다(monkeypatch):
    master = enter()
    made = master.post("/api/admin/accounts", json={"email": "ops@example.com", "role": "community"}).json()
    renewed = master.post(f"/api/admin/accounts/{made['id']}/link").json()["token"]
    browser = TestClient(app)
    assert browser.post("/api/admin/link", json={"token": made["token"]}).status_code == 404
    assert browser.post("/api/admin/link", json={"token": renewed}).status_code == 200
    monkeypatch.setattr(admin, "LINK_KEEP", timedelta(0))
    late = master.post(f"/api/admin/accounts/{made['id']}/link").json()["token"]
    assert browser.post("/api/admin/link", json={"token": late}).status_code == 404


def test_비밀번호를_다시_정하면_다른_브라우저의_로그인이_풀린다():
    master, old = enter(), enter("community")
    ops = master.get("/api/admin/accounts").json()["items"][1]
    token = master.post(f"/api/admin/accounts/{ops['id']}/link").json()["token"]
    assert old.get("/api/admin/me").status_code == 200  # 새로 정할 때까지는 그대로 쓴다
    new = TestClient(app)
    new.post("/api/admin/link/password", json={"token": token, "password": "새-비밀번호-5678"})
    assert old.get("/api/admin/me").status_code == 401 and new.get("/api/admin/me").status_code == 200
    assert login("community@example.com").status_code == 401
    assert login("community@example.com", "새-비밀번호-5678").status_code == 200


def test_로그인하는_도중에_비밀번호를_새로_정하면_옛_비밀번호로는_들어올_수_없다(monkeypatch):
    enter("community")
    ops = next(a for a in admin.accounts() if a["role"] == "community")
    real = admin.password_matches

    def slow(password, stored):
        matched = real(password, stored)
        admin.set_password(admin.renew_link(ops["id"]), "새-비밀번호-5678")
        return matched

    monkeypatch.setattr(admin, "password_matches", slow)
    assert login("community@example.com").status_code == 401


def test_역할을_바꾸거나_지우면_바로_반영된다():
    master, other = enter(), enter("college", IT)
    made = next(a for a in master.get("/api/admin/accounts").json()["items"] if a["college"] == IT)
    url = f"/api/admin/accounts/{made['id']}"
    assert master.put(url, json={"role": "college", "college": "없는대학"}).status_code == 422
    assert master.put(url, json={"role": "college"}).status_code == 422
    assert master.put(url, json={"role": "college", "college": DESIGN}).status_code == 200
    assert other.get("/api/admin/me").json()["college"] == DESIGN
    assert master.put(url, json={"role": "community", "college": DESIGN}).status_code == 200
    me = other.get("/api/admin/me").json()
    assert (me["college"], me["menus"]) == (None, ["reports"])  # 단과대 관리자가 아니면 단과대를 남기지 않는다
    assert master.post(f"{url}/remove").status_code == 200
    assert other.get("/api/admin/me").status_code == 401
    assert master.post(f"{url}/remove").status_code == 404


def test_내_계정은_바꾸거나_지울_수_없다():
    """그래서 전체 관리자가 하나도 없는 일은 생기지 않는다."""
    master = enter()
    mine = master.get("/api/admin/accounts").json()["items"][0]
    assert mine["mine"]
    assert master.put(f"/api/admin/accounts/{mine['id']}", json={"role": "community"}).status_code == 409
    assert master.post(f"/api/admin/accounts/{mine['id']}/remove").status_code == 409


def test_같은_이메일이나_이메일이_아닌_것으로는_초대할_수_없다():
    master = enter()
    again = master.post("/api/admin/accounts", json={"email": "All@Example.com", "role": "community"})
    assert (again.status_code, again.json()["detail"]) == (409, "이미 관리자로 등록된 이메일이에요.")
    for email in ("", "이메일", "a b@example.com", "a@b"):
        assert master.post("/api/admin/accounts", json={"email": email, "role": "community"}).status_code == 422


def test_명령으로_admin_계정을_만들고_비밀번호를_무작위_hex로_정한다(monkeypatch, capsys):
    def run() -> tuple[str, str]:
        monkeypatch.setattr("sys.argv", ["create_admin", "admin", "--hex"])
        assert create_admin.main() == 0
        who, password = capsys.readouterr().out.splitlines()
        return who, password

    who, first = run()
    assert who == "학사운영팀 (admin)" and re.fullmatch(r"[0-9a-f]{32}", first)
    browser = TestClient(app)
    assert login("admin", first, browser).status_code == 200
    assert browser.get("/api/admin/me").json()["role"] == "all"
    # 다시 돌리면 계정은 하나 그대로이고, 전 비밀번호와 로그인은 풀린다
    _, second = run()
    assert first != second and [a["email"] for a in admin.accounts()] == ["admin"]
    assert browser.get("/api/admin/me").status_code == 401
    assert (login("admin", first).status_code, login("admin", second).status_code) == (401, 200)


@pytest.mark.parametrize("role,college", [("college", IT), ("community", None)])
def test_전체_관리자만_계정을_다룬다(role, college):
    browser = enter(role, college)
    assert browser.get("/api/admin/accounts").status_code == 403
    invite = {"email": "new@example.com", "role": "all"}
    assert browser.post("/api/admin/accounts", json=invite).status_code == 403
    assert TestClient(app).post("/api/admin/accounts", json=invite).status_code == 401


def test_오래_쓰지_않으면_로그인이_풀리고_쓰면_이어진다(monkeypatch):
    enter()
    busy, also, idle = (TestClient(app) for _ in range(3))  # 한 관리자가 브라우저 셋으로 들어왔다
    for browser in (busy, also, idle):
        login("all@example.com", browser=browser)
    real = admin._now

    def at(**later):
        monkeypatch.setattr(admin, "_now", lambda: real() + timedelta(**later))
        return [browser.get("/api/admin/me").status_code for browser in (busy, also)]

    # 5분마다 쓰는 브라우저는 하루가 지나도 이어진다. 둘을 번갈아 써도 한쪽만 이어지지 않는다
    assert all(at(minutes=5 * n) == [200, 200] for n in range(24 * 12))
    assert idle.get("/api/admin/me").status_code == 401
    assert at(hours=24 + 11) == [200, 200]
    assert at(hours=24 + 11 + 13) == [401, 401]
