"""Sentry로 학생 정보가 나가지 않는지 본다. 네트워크는 쓰지 않는다."""

import json
from datetime import datetime, time

import pytest
import sentry_sdk
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sentry_sdk.transport import Transport

from app import monitoring
from app.scheduler import KST, run_due
from app.store import store

SECRET = "hidden-value-20269999"


class Recorder(Transport):
    """보내는 대신 모아 둔다."""

    def __init__(self, options=None):
        super().__init__(options)
        self.sent: list[str] = []
        self.items: list[tuple] = []

    def capture_envelope(self, envelope):
        self.sent.append(envelope.serialize().decode())
        self.items += [(item.type, item.payload.json) for item in envelope.items]


@pytest.fixture
def recorder():
    transport = Recorder()
    sentry_sdk.init(**monitoring.options("https://key@o1.ingest.us.sentry.io/1"), transport=transport)
    yield transport
    sentry_sdk.get_global_scope().set_client(None)


def test_에러의_종류와_위치만_보내고_값은_보내지_않는다(recorder):
    app = FastAPI()

    @app.post("/login/{student_id}")
    def login(student_id: str, body: dict):
        password = body["password"]
        raise ValueError(f"로그인 실패: {password}")

    client = TestClient(app, raise_server_exceptions=False)
    response = client.post(
        f"/login/{SECRET}?id={SECRET}",
        json={"password": SECRET},
        headers={"X-Student-Id": SECRET, "Cookie": f"a={SECRET}"},
    )
    assert response.status_code == 500
    sentry_sdk.flush()

    errors = [payload["exception"]["values"][0] for kind, payload in recorder.items if kind == "event"]
    assert [e["type"] for e in errors] == ["ValueError"]
    assert errors[0]["stacktrace"]["frames"][-1]["function"] == "login"
    everything = "".join(recorder.sent) + json.dumps([p for _, p in recorder.items], ensure_ascii=False)
    assert SECRET not in everything


def test_수집이_실패하면_알린다(recorder):
    store.reset()

    def job():
        raise RuntimeError(SECRET)

    assert run_due(datetime(2026, 12, 4, 5, 1, tzinfo=KST), [time(5), time(12)], job) == "failed"
    sentry_sdk.flush()
    checks = [p for kind, p in recorder.items if kind == "check_in"]
    assert [c["status"] for c in checks] == ["in_progress", "error"]
    assert checks[0]["monitor_config"]["schedule"]["value"] == "0 5,12 * * *"
    assert "event" in [kind for kind, _ in recorder.items]
    assert SECRET not in "".join(recorder.sent)


def test_분이_다른_시각들은_감시하지_않는다():
    assert monitoring.cron_config([time(5, 0), time(12, 30)]) is None
