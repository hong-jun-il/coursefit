"""커뮤니티 사진을 저장하기 좋게 바꾼다: 무엇을 올리든 작은 WebP 하나로 만든다.

JPG, PNG, WebP, HEIC(아이폰)를 받아 긴 변을 1600px로 줄이고 WebP로 저장한다.
촬영 위치 같은 사진 정보(EXIF)는 새 파일에 옮기지 않는다. 익명 게시판이라 꼭 빠져야 한다.
"""

from concurrent.futures import ThreadPoolExecutor
from io import BytesIO
from typing import NamedTuple

from PIL import Image, ImageOps
from pillow_heif import register_heif_opener

register_heif_opener(thumbnails=False)  # Pillow가 HEIC도 열 수 있게 한다

FORMATS = ("JPEG", "PNG", "WEBP", "HEIF")
MAX_SIDE = 1600  # 긴 변의 길이
AVATAR_SIDE = 256  # 프로필 사진은 가운데를 이 크기의 정사각형으로 자른다
MAX_PIXELS = 50_000_000  # 이보다 큰 사진은 펼치지 않는다 (아이폰의 4800만 화소까지 받는다)
QUALITY = 80

# 큰 사진 한 장을 펼치면 메모리를 200MB 가까이 쓴다. 서버의 한도(512MB)를 넘지 않게 한 번에 한 장만 바꾼다.
# 바꾸는 일은 늘 같은 스레드가 한다. 메모리 할당기(glibc)가 스레드마다 쓴 메모리를 쥐고 있어서,
# 요청을 받은 스레드가 저마다 바꾸면 한 장에 약 28MB씩 여러 곳에 쌓인다.
_converter = ThreadPoolExecutor(max_workers=1, thread_name_prefix="photo")


class BadImage(Exception):
    """사진으로 열 수 없거나 너무 크다. 글은 그대로 화면에 보여준다."""


class Photo(NamedTuple):
    data: bytes  # WebP 파일
    width: int
    height: int


def to_webp(raw: bytes) -> Photo:
    """사진 파일을 작은 WebP로 바꾼다."""
    return _safely(raw, square=False)


def to_avatar(raw: bytes) -> Photo:
    """프로필 사진. 가운데를 정사각형으로 잘라 작은 WebP로 바꾼다."""
    return _safely(raw, square=True)


def _safely(raw: bytes, square: bool) -> Photo:
    try:
        return _converter.submit(_convert, raw, square).result()
    except BadImage:
        raise
    except Exception as error:  # 깨진 파일은 형식마다 다른 예외를 낸다
        raise BadImage("사진을 열지 못했어요. 다른 사진을 골라 주세요.") from error


def _convert(raw: bytes, square: bool = False) -> Photo:
    # 1. 연다. 확장자가 아니라 내용을 보고 가린다. 이때는 크기만 읽고 아직 펼치지 않는다.
    with Image.open(BytesIO(raw), formats=FORMATS) as image:
        if image.width * image.height > MAX_PIXELS:
            raise BadImage("사진이 너무 커요. 더 작은 사진을 골라 주세요.")

        # 2. 줄인다. JPG는 펼칠 때부터 작게 읽어 메모리를 아낀다.
        image.draft("RGB", (MAX_SIDE, MAX_SIDE))
        transparent = image.has_transparency_data
        small: Image.Image = image if image.mode in ("RGB", "RGBA") else image.convert("RGBA" if transparent else "RGB")
        small.thumbnail((MAX_SIDE, MAX_SIDE), Image.Resampling.LANCZOS)

        # 3. 눕혀 찍은 사진을 바로 세운다. 방향은 사진 정보에 적혀 있어서, 지우기 전에 해야 한다.
        small = ImageOps.exif_transpose(small)
        if square:
            small = ImageOps.fit(small, (AVATAR_SIDE, AVATAR_SIDE), Image.Resampling.LANCZOS)

        # 4. WebP로 저장한다. 빈 값을 넘겨 위치, 촬영 시각 같은 사진 정보를 뺀다.
        out = BytesIO()
        small.save(out, "WEBP", quality=QUALITY, method=4, exif=b"", xmp=b"")
        return Photo(out.getvalue(), small.width, small.height)
