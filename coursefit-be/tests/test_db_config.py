"""DB 접속 정보는 환경 변수에서만 읽는다."""

import pytest
from sqlalchemy.engine import make_url

from app import db


def test_DATABASE_URL이_있으면_그것을_쓴다(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", "postgresql+psycopg://someone@db.example:5432/other")
    assert db.database_url() == "postgresql+psycopg://someone@db.example:5432/other"


def test_없으면_계정_값으로_로컬_주소를_만든다(monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.setenv("POSTGRES_USER", "someone")
    monkeypatch.setenv("POSTGRES_PASSWORD", "p@ss/word:1")  # 주소에 그대로 넣으면 깨지는 글자
    monkeypatch.setenv("POSTGRES_DB", "mydb")
    url = make_url(db.database_url())
    assert (url.username, url.password, url.host, url.port, url.database) == (
        "someone",
        "p@ss/word:1",
        "localhost",
        5432,
        "mydb",
    )
    assert make_url(db.local_url("coursefit_test")).database == "coursefit_test"


def test_비밀번호가_없으면_기본값으로_붙지_않고_멈춘다(monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.delenv("POSTGRES_PASSWORD", raising=False)
    with pytest.raises(RuntimeError, match=".env"):
        db.database_url()


def test_풀_크기는_환경_변수로_바꾼다(monkeypatch):
    monkeypatch.setenv("DB_POOL_SIZE", "8")
    monkeypatch.setenv("DB_MAX_OVERFLOW", "2")
    pool = db.make_engine("postgresql+psycopg://someone@db.example:5432/other").pool
    assert (pool.size(), pool._max_overflow) == (8, 2)


def test_풀_크기가_없으면_기본값_고정풀을_쓴다(monkeypatch):
    monkeypatch.delenv("DB_POOL_SIZE", raising=False)
    monkeypatch.setenv("DB_MAX_OVERFLOW", "")
    pool = db.make_engine("postgresql+psycopg://someone@db.example:5432/other").pool
    assert (pool.size(), pool._max_overflow) == (5, 0)


@pytest.mark.parametrize("value", ["많이", "0", "-1", "2.5"])
def test_풀_크기가_잘못되면_멈춘다(monkeypatch, value):
    monkeypatch.setenv("DB_POOL_SIZE", value)
    with pytest.raises(RuntimeError, match="DB_POOL_SIZE"):
        db.make_engine("postgresql+psycopg://someone@db.example:5432/other")
