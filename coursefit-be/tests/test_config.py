"""백엔드 운영 설정은 app/config.py에서 환경 변수로 읽고 검증한다."""

import pytest

from app import config, demo


def test_풀_크기와_데모_보관_수의_기본값(monkeypatch):
    for name in ("DB_POOL_SIZE", "DB_MAX_OVERFLOW", "DEMO_KEEP"):
        monkeypatch.delenv(name, raising=False)
    assert config.db_pool_size() == 5
    assert config.db_max_overflow() == 0
    assert config.demo_keep() == 500
    assert demo.keep() == 500


def test_환경_변수로_설정값을_바꾼다(monkeypatch):
    monkeypatch.setenv("DB_POOL_SIZE", "8")
    monkeypatch.setenv("DB_MAX_OVERFLOW", "2")
    monkeypatch.setenv("DEMO_KEEP", "2000")
    monkeypatch.setenv("JONGJEONGSI_LOGIN", "on")
    monkeypatch.setenv("DEMO_LOGIN", "yes")
    monkeypatch.setenv("CHAT_SOCKET_URL", "wss://example.com/api/chat/ws")
    monkeypatch.setenv("PROGRAM_SCHEDULE", "off")
    assert config.db_pool_size() == 8
    assert config.db_max_overflow() == 2
    assert config.demo_keep() == 2000
    assert demo.keep() == 2000
    assert config.portal_login_enabled() is True
    assert config.demo_login_enabled() is True
    assert config.chat_socket_url() == "wss://example.com/api/chat/ws"
    assert config.program_schedule() == "off"


def test_DEMO_KEEP가_비어_있으면_demo_KEEP_상수를_따른다(monkeypatch):
    monkeypatch.delenv("DEMO_KEEP", raising=False)
    monkeypatch.setattr("app.demo.KEEP", 3)
    assert demo.keep() == 3


@pytest.mark.parametrize("value", ["많이", "0", "-1", "2.5"])
def test_DB_POOL_SIZE가_잘못되면_멈춘다(monkeypatch, value):
    monkeypatch.setenv("DB_POOL_SIZE", value)
    with pytest.raises(RuntimeError, match="DB_POOL_SIZE"):
        config.db_pool_size()


@pytest.mark.parametrize("value", ["많이", "-1", "2.5"])
def test_DB_MAX_OVERFLOW가_잘못되면_멈춘다(monkeypatch, value):
    monkeypatch.setenv("DB_MAX_OVERFLOW", value)
    with pytest.raises(RuntimeError, match="DB_MAX_OVERFLOW"):
        config.db_max_overflow()


@pytest.mark.parametrize("value", ["많이", "0", "-5", "1.5"])
def test_DEMO_KEEP가_잘못되면_멈춘다(monkeypatch, value):
    monkeypatch.setenv("DEMO_KEEP", value)
    with pytest.raises(RuntimeError, match="DEMO_KEEP"):
        demo.keep()
