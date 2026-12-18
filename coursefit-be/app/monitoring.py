"""에러와 수집 실패를 Sentry로 알린다. SENTRY_DSN이 없으면 아무것도 보내지 않는다.

종정시 비밀번호, 이름, 성적을 다루므로 "어떤 종류의 에러가 몇 번째 줄에서 났는지"만 보낸다.
변수 값, 요청 내용, 에러 메시지는 보내지 않는다. 메시지에는 학번 같은 값이 섞인다 (예: DB 오류의 매개변수).
자세한 내용은 파드 로그에서 본다.
예외는 alert로 보내는 알림뿐이다. 우리가 직접 쓴 글이라 내용까지 보낸다 (예: 강의 수집의 전공 이름과 강의 개수).
"""

import os
from datetime import time
from typing import Any

import sentry_sdk
from sentry_sdk.integrations.logging import LoggingIntegration


class Alert(Exception):
    """사람이 읽을 알림. 내용을 가리지 않고 보내므로, 학생 정보가 섞일 수 있는 값을 넣지 않는다."""


def alert(text: str, key: str, cause: Exception | None = None) -> None:
    """알림을 보낸다. Sentry는 key가 같으면 한 문제로 묶는다. 날짜를 넣으면 날마다 새 알림이 된다."""
    error = Alert(text)
    error.__cause__ = cause  # 어디서 났는지도 함께 간다. 원래 에러의 메시지는 가려진다
    with sentry_sdk.new_scope() as scope:
        scope.fingerprint = [key]
        sentry_sdk.capture_exception(error)


def _only_where_it_broke(event: Any, _: Any) -> Any:
    """보내기 직전에 값이 섞일 수 있는 것을 지운다. 에러의 종류와 위치만 남는다 (Alert는 내용도 남긴다)."""
    for key in ("request", "user", "extra", "breadcrumbs", "logentry", "message"):
        event.pop(key, None)
    for error in (event.get("exception") or {}).get("values") or []:
        if (error.get("module"), error.get("type")) != (Alert.__module__, Alert.__name__):
            error["value"] = "(가림: 파드 로그에서 확인)"
    return event


def options(dsn: str) -> dict[str, Any]:
    return {
        "dsn": dsn,
        "before_send": _only_where_it_broke,
        # SDK가 처음부터 모으지 않게 한다. 정하지 않은 항목은 기본으로 모은다.
        "data_collection": {
            "user_info": False,
            "cookies": {"mode": "off"},
            "http_headers": {"request": {"mode": "off"}},
            "http_bodies": [],
            "url_query_params": {"mode": "off"},
            "database_query_data": False,
            "stack_frame_variables": False,
        },
        "max_request_body_size": "never",
        "max_breadcrumbs": 0,
        "auto_session_tracking": False,
        # 학교 사이트로 보내는 요청에 Sentry 헤더를 붙이지 않는다.
        "trace_propagation_targets": [],
        # 로그 문장은 보내지 않는다.
        "disabled_integrations": [LoggingIntegration()],
    }


def start() -> None:
    dsn = os.environ.get("SENTRY_DSN")
    if dsn:
        sentry_sdk.init(**options(dsn))


def cron_config(times: list[time]) -> Any:
    """Sentry가 "돌 시각에 안 돌았다"를 알 수 있게 예약 시각을 알려 준다.

    분이 서로 다른 시각들은 crontab 한 줄로 적을 수 없어 None을 준다 (감시하지 않는다).
    """
    if len({t.minute for t in times}) != 1:
        return None
    hours = ",".join(str(t.hour) for t in times)
    return {
        "schedule": {"type": "crontab", "value": f"{times[0].minute} {hours} * * *"},
        "timezone": "Asia/Seoul",
        "checkin_margin": 10,  # 예약 시각에서 이만큼(분) 지나도 시작하지 않으면 알린다
        "max_runtime": 15,  # 이만큼(분) 지나도 끝나지 않으면 알린다
    }
