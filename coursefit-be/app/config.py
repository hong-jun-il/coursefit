"""백엔드가 환경 변수에서 읽는 운영 설정 (deploy/k8s의 backend-config ConfigMap과 맞춘다).

비밀번호·접속 주소 같은 비밀 값은 각 연결 모듈(db, sessions, photos, monitoring)이 읽고,
운영 중에 바꾸는 일반 설정은 여기서 읽고 검증한다.
"""

import os


def env_flag(name: str) -> bool:
    """켜고 끄는 설정. 1, on, true, yes일 때만 켜진다."""
    return os.environ.get(name, "").strip().lower() in ("1", "on", "true", "yes")


def env_int(name: str, default: int, *, minimum: int = 0) -> int:
    """정수 설정. 비어 있으면 기본값을 쓰고, 숫자가 아니거나 minimum보다 작으면 멈춘다."""
    raw = os.environ.get(name, "").strip()
    if not raw:
        return default
    try:
        value = int(raw)
    except ValueError:
        raise RuntimeError(f"{name}는 {minimum} 이상의 정수여야 해요: {raw!r}") from None
    if value < minimum:
        raise RuntimeError(f"{name}는 {minimum} 이상의 정수여야 해요: {raw!r}")
    return value


def env_text(name: str) -> str | None:
    """문자열 설정. 비어 있으면 None."""
    value = os.environ.get(name, "").strip()
    return value or None


def portal_login_enabled() -> bool:
    """종정시 계정으로 로그인을 받을지. JONGJEONGSI_LOGIN=on일 때만 받는다."""
    return env_flag("JONGJEONGSI_LOGIN")


def demo_login_enabled() -> bool:
    """데모 로그인을 받을지. DEMO_LOGIN=on일 때만 받는다."""
    return env_flag("DEMO_LOGIN")


def demo_keep(default: int = 500) -> int:
    """남겨 둘 데모 학생 수. DEMO_KEEP이 없으면 기본값을 쓴다."""
    return env_int("DEMO_KEEP", default, minimum=1)


def db_pool_size() -> int:
    """프로세스마다 상시 유지하는 DB 연결 수. 기본 5."""
    return env_int("DB_POOL_SIZE", 5, minimum=1)


def db_max_overflow() -> int:
    """몰릴 때 추가로 여는 임시 DB 연결 수. 기본 0 (고정 풀)."""
    return env_int("DB_MAX_OVERFLOW", 0, minimum=0)


def chat_socket_url() -> str | None:
    """브라우저가 직접 붙을 채팅 웹소켓 주소. 비어 있으면 화면과 같은 주소로 연다."""
    return env_text("CHAT_SOCKET_URL")


def program_schedule() -> str | None:
    """비교과 수집 시각. 비어 있으면 기본 시각을 쓰고, off면 끈다."""
    return os.environ.get("PROGRAM_SCHEDULE")
