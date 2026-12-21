"""테스트용 관리자. 실제 계정이 아니다."""

from fastapi.testclient import TestClient

from app import admin
from app.admin import Role
from app.main import app

PASSWORD = "비밀번호-1234"


def enter(role: Role = "all", college: str | None = None, email: str | None = None) -> TestClient:
    """그 역할의 관리자를 만들고, 로그인한 브라우저를 돌려준다. 브라우저마다 쿠키를 따로 들고 있다."""
    _, token = admin.invite(email or f"{role}@example.com", role, college)
    browser = TestClient(app)
    done = browser.post("/api/admin/link/password", json={"token": token, "password": PASSWORD})
    assert done.status_code == 200, done.text
    return browser
