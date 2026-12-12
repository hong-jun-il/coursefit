"""커뮤니티 사진 파일을 두는 곳. 어느 글의 사진인지는 DB(community_photo)에 있다.

- 버킷: PHOTO_BUCKET이 있을 때. OCI Object Storage의 S3 호환 주소에 boto3로 붙는다.
  버킷은 비공개로 두고 백엔드가 읽어서 준다.
- 폴더: 없을 때. 개발용으로 coursefit-be/uploads에 둔다 (PHOTO_DIR로 바꿀 수 있다).
"""

import os
from pathlib import Path
from typing import Any, Protocol

import boto3
from botocore.config import Config
from botocore.exceptions import BotoCoreError, ClientError

from app import db  # noqa: F401  .env를 읽는다. 아래 build()가 그 값을 본다.

LOCAL_DIR = Path(__file__).resolve().parent.parent / "uploads"


class PhotosUnavailable(Exception):
    """사진을 두는 곳에 닿지 못했다."""


class PhotoFiles(Protocol):
    def put(self, photo_id: str, data: bytes) -> None: ...
    def get(self, photo_id: str) -> bytes | None: ...
    def delete(self, photo_id: str) -> None: ...


class LocalPhotos:
    """내 컴퓨터의 폴더에 둔다."""

    def __init__(self, folder: Path) -> None:
        self.folder = folder

    def _path(self, photo_id: str) -> Path:
        return self.folder / f"{photo_id}.webp"

    def put(self, photo_id: str, data: bytes) -> None:
        try:
            self.folder.mkdir(parents=True, exist_ok=True)
            self._path(photo_id).write_bytes(data)
        except OSError as error:
            raise PhotosUnavailable from error

    def get(self, photo_id: str) -> bytes | None:
        try:
            return self._path(photo_id).read_bytes()
        except FileNotFoundError:
            return None
        except OSError as error:
            raise PhotosUnavailable from error

    def delete(self, photo_id: str) -> None:
        try:
            self._path(photo_id).unlink(missing_ok=True)
        except OSError as error:
            raise PhotosUnavailable from error


class BucketPhotos:
    """OCI Object Storage에 둔다."""

    def __init__(self, client: Any, bucket: str) -> None:
        self._client = client
        self._bucket = bucket

    @staticmethod
    def _key(photo_id: str) -> str:
        return f"community/{photo_id}.webp"

    def put(self, photo_id: str, data: bytes) -> None:
        try:
            self._client.put_object(Bucket=self._bucket, Key=self._key(photo_id), Body=data, ContentType="image/webp")
        except (BotoCoreError, ClientError) as error:
            raise PhotosUnavailable from error

    def get(self, photo_id: str) -> bytes | None:
        try:
            return self._client.get_object(Bucket=self._bucket, Key=self._key(photo_id))["Body"].read()
        except ClientError as error:
            if error.response.get("Error", {}).get("Code") in ("NoSuchKey", "404"):
                return None
            raise PhotosUnavailable from error
        except BotoCoreError as error:
            raise PhotosUnavailable from error

    def delete(self, photo_id: str) -> None:
        try:
            self._client.delete_object(Bucket=self._bucket, Key=self._key(photo_id))
        except ClientError as error:
            if error.response.get("Error", {}).get("Code") in ("NoSuchKey", "404"):
                return
            raise PhotosUnavailable from error
        except BotoCoreError as error:
            raise PhotosUnavailable from error


def build() -> PhotoFiles:
    bucket = os.environ.get("PHOTO_BUCKET")
    if not bucket:
        return LocalPhotos(Path(os.environ.get("PHOTO_DIR") or LOCAL_DIR))
    client = boto3.client(
        "s3",
        endpoint_url=os.environ["PHOTO_ENDPOINT"],
        region_name=os.environ["PHOTO_REGION"],
        aws_access_key_id=os.environ["PHOTO_ACCESS_KEY"],
        aws_secret_access_key=os.environ["PHOTO_SECRET_KEY"],
        config=Config(
            s3={"addressing_style": "path"},
            # 새 boto3가 기본으로 붙이는 검사값을 S3 호환 저장소는 모를 수 있어, 꼭 필요할 때만 붙인다
            request_checksum_calculation="when_required",
            response_checksum_validation="when_required",
            connect_timeout=3,
            read_timeout=10,
            retries={"total_max_attempts": 2},
        ),
    )
    return BucketPhotos(client, bucket)


photos = build()
