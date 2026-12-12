"""쓰지 않는 커뮤니티 사진을 지우고 끝난다.

운영에서는 쿠버네티스 CronJob이 하루 한 번 부른다 (deploy/k8s/65-clean-photos.yaml).

    python -m app.clean_photos

지우는 것: 올린 지 하루가 넘었는데 어느 글에도 붙지 않은 사진, 신고된 채 지운 지 30일이 지난 글과 그 사진.
"""

import logging
import sys

import sentry_sdk

from app import community, monitoring
from app.photos import PhotosUnavailable, photos
from app.store import store

log = logging.getLogger(__name__)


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


def main() -> int:
    logging.basicConfig(level=logging.INFO)
    monitoring.start()
    store.init()
    posts = community.purge_hidden_posts()
    ids = community.take_unused_photos()
    done = remove(ids)
    log.info("숨긴 글 %d개, 사진 %d/%d장 지움", posts, done, len(ids))
    sentry_sdk.flush()
    return 0 if done == len(ids) else 1


if __name__ == "__main__":
    sys.exit(main())
