"""학교 사이트를 한 번 수집하고 끝난다. 운영에서는 쿠버네티스 CronJob이 정해진 시각에 부른다.

    python -m app.collect            # 비교과 (deploy/k8s/60-collect.yaml)
    python -m app.collect lectures   # 개설 강의 (deploy/k8s/62-collect-lectures.yaml)

같은 회차를 이미 돌렸으면 아무것도 하지 않는다 (DB의 실행 기록 job_run). 강의는 그날 이미 성공했어도 건너뛴다.
실패하면 종료 코드 1로 끝난다.
"""

import logging
import os
import sys
from datetime import datetime

import sentry_sdk

from app import monitoring, scheduler
from app.store import store


def main(name: str = "programs") -> int:
    job = scheduler.JOBS[name]
    logging.basicConfig(level=logging.WARNING)
    scheduler.log.setLevel(logging.INFO)  # 수집 결과 한 줄을 파드 로그에 남긴다
    monitoring.start()
    times = scheduler.parse_schedule(os.environ.get(job.env), job.default)
    store.init()
    result = scheduler.run_due(datetime.now(scheduler.KST), times, job=job)
    sentry_sdk.flush()  # 금방 꺼지는 프로세스라, 보내던 것을 마저 보낸다
    if result is None:
        scheduler.log.info("이미 돌았거나(강의는 오늘 끝났거나) 예약이 꺼져 있어 건너뜀")
    return 1 if result == "failed" else 0


if __name__ == "__main__":
    sys.exit(main(*sys.argv[1:2]))
