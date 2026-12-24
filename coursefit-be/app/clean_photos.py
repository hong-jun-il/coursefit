"""쓰지 않는 커뮤니티 사진을 지우고 끝난다.

운영에서는 쿠버네티스 CronJob이 하루 한 번 부른다 (deploy/k8s/65-clean-photos.yaml).

    python -m app.clean_photos

지우는 것: 올린 지 하루가 넘었는데 어느 글에도 붙지 않은 사진, 신고된 채 지운 지 30일이 지난 글과 그 사진.
돌 때마다 DB에 실행 기록(job_run)을 남긴다. 관리자 화면의 자동 작업에서 지금 돌릴 수도 있다 (app/api/admin/jobs.py).
"""

import logging
import sys
from datetime import datetime

import sentry_sdk

from app import community, monitoring
from app.photos import PhotosUnavailable, photos
from app.store import KST, store

log = logging.getLogger(__name__)
JOB, SCHEDULE = "photos", "04:30"  # 실행 기록의 이름과, 운영에서 도는 시각 (deploy/k8s/65-clean-photos.yaml)


def remove(photo_ids: list[str]) -> int:
    """사진의 파일과 기록을 지운다. 파일을 지우지 못한 것은 기록을 남겨 다음에 다시 시도한다. 지운 수를 돌려준다."""
    done = 0
    for photo_id in photo_ids:
        try:
            photos.delete(photo_id)
        except PhotosUnavailable:
            log.warning("사진 파일을 지우지 못해 다음에 다시 시도함")
            continue
        community.forget_photo(photo_id)
        done += 1
    return done


def run() -> bool:
    """한 번 정리하고 실행 기록을 남긴다. 지우지 못한 사진이 있으면 False."""
    slot = datetime.now(KST).isoformat(timespec="milliseconds")
    if not store.claim_job(JOB, slot):
        return True  # 같은 때에 다른 곳에서 이미 돌고 있다
    try:
        posts = community.purge_hidden_posts()
        ids = community.take_unused_photos()
        done = remove(ids)
    except Exception as error:
        store.finish_job(JOB, slot, "failed", type(error).__name__)
        raise
    ok = done == len(ids)
    detail = f"사진 {done}장, 숨긴 글 {posts}개를 지움" + ("" if ok else f"\n사진 {len(ids) - done}장은 지우지 못함")
    store.finish_job(JOB, slot, "ok" if ok else "failed", detail)
    log.info(detail)
    return ok


def main() -> int:
    logging.basicConfig(level=logging.INFO)
    monitoring.start()
    store.init()
    ok = run()
    sentry_sdk.flush()
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
