"""K-MOOC 강좌. 국가평생교육진흥원의 강좌정보 API(공공데이터포털)에서 읽어 온다.

- 인증키는 KMOOC_API_KEY로 받는다. 없으면 로드맵에 K-MOOC를 보여주지 않는다.
- 목록 API에는 검색이 없어 전체(약 9천 건)를 받아 하루 동안 들고 있다. 학점을 셈할 시간은 강좌마다 상세에서 읽는다.
- 같은 강좌가 학기마다 새로 열려 여러 번 들어 있다. 기관과 이름이 같으면 가장 최근에 열린 것 하나만 남긴다.
- 수강 신청이 끝난 지 1년이 지난 강좌는 다시 열릴지 알 수 없어 뺀다.
"""

import logging
import os
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from typing import Any
from urllib.parse import unquote

import httpx

log = logging.getLogger("uvicorn.error")
API = "https://apis.data.go.kr/B552881/kmooc_v2_0"
TTL = 24 * 3600.0
PAGE = 1000
WORKERS = 4
TRIES = 4  # 게이트웨이가 가끔 연결을 끊는다
ENDED_WITHIN = 365 * 86400


class KmoocError(Exception):
    """K-MOOC 강좌를 읽지 못했다."""


def _int(value: Any) -> int:
    try:
        return int(value)
    except (TypeError, ValueError):
        return 0


def latest(rows: list[dict[str, Any]], now: float) -> list[dict[str, Any]]:
    """기관과 이름이 같은 강좌는 최근 것만, 신청이 끝난 지 1년이 지난 것은 빼고, 최근에 열린 순으로."""
    newest: dict[tuple[str, str], dict[str, Any]] = {}
    for r in sorted(rows, key=lambda r: _int(r.get("enrollment_start"))):
        name = " ".join(str(r.get("name") or "").split())
        if not name or r.get("public_yn") != "Y":
            continue
        newest[(str(r.get("org")), name)] = {
            "id": str(r["id"]),
            "name": name,
            "org": str(r.get("org") or ""),
            "org_name": str(r.get("org_name") or ""),
            "start": _int(r.get("enrollment_start")),
            "end": _int(r.get("enrollment_end")),
        }
    kept = [c for c in newest.values() if c["end"] >= now - ENDED_WITHIN]
    return sorted(kept, key=lambda c: -c["start"])


def match(courses: list[dict[str, Any]], query: str) -> list[dict[str, Any]]:
    """강좌 이름이나 기관에 찾는 말이 모두 들어 있는 강좌."""
    words = query.lower().split()
    return [c for c in courses if all(w in f"{c['name']} {c['org_name']}".lower() for w in words)]


class Kmooc:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._courses: list[dict[str, Any]] = []
        self._read_at = 0.0
        self._details: dict[str, dict[str, Any]] = {}
        self._client = httpx.Client(timeout=20.0)  # 연결을 이어서 쓴다

    @property
    def available(self) -> bool:
        return bool(os.environ.get("KMOOC_API_KEY", "").strip())

    def _get(self, path: str, **params: Any) -> dict[str, Any]:
        key = unquote(os.environ.get("KMOOC_API_KEY", "").strip())
        for left in reversed(range(TRIES)):
            try:
                response = self._client.get(f"{API}/{path}", params={"serviceKey": key, **params})
                response.raise_for_status()
                body = response.json()
                break
            except httpx.TransportError as error:
                if not left:
                    raise KmoocError(type(error).__name__) from None
                time.sleep(0.3 * (TRIES - left))
            except (httpx.HTTPError, ValueError) as error:
                # 요청 주소에 인증키가 들어 있어 원래 에러를 남기지 않는다
                raise KmoocError(type(error).__name__) from None
        if not isinstance(body, dict) or body.get("resultCode") != "00":
            raise KmoocError("응답이 정상이 아니에요")
        return body

    def _page(self, number: int) -> dict[str, Any]:
        return self._get("courseList_v2_0", Page=number, Size=PAGE)

    def courses(self) -> list[dict[str, Any]]:
        """담을 수 있는 강좌 전체. 하루에 한 번 다시 받고, 다시 받지 못하면 지난번 것을 쓴다."""
        with self._lock:
            if self._courses and time.monotonic() - self._read_at < TTL:
                return self._courses
            try:
                first = self._page(1)
                pages = range(2, -(-_int(first.get("totalCount")) // PAGE) + 1)
                with ThreadPoolExecutor(WORKERS) as pool:
                    rest = list(pool.map(self._page, pages))
                rows = [r for body in [first, *rest] for r in body.get("items") or []]
                if not rows:
                    raise KmoocError("강좌가 없어요")
            except KmoocError:
                if not self._courses:
                    raise
                self._read_at = time.monotonic() - TTL + 600  # 10분 뒤에 다시 받아 본다
                return self._courses
            self._courses = latest(rows, time.time())
            self._details.clear()
            self._read_at = time.monotonic()
            return self._courses

    def detail(self, course: dict[str, Any]) -> dict[str, Any]:
        """강좌에 학습인정시간(초), 영상 시간(초), 이수증을 주는지를 더한다."""
        hit = self._details.get(course["id"])
        if hit is None:
            got = self._get("courseDetail_v2_0", CourseId=course["id"]).get("results") or {}
            hit = {
                "playtime": _int(got.get("course_playtime")),
                "video": _int(got.get("vod_playtime")),
                "certificate": got.get("certificate_yn") == "Y",
            }
            self._details[course["id"]] = hit
        return {**course, **hit}

    def details(self, courses: list[dict[str, Any]]) -> list[dict[str, Any]]:
        """여러 강좌의 상세를 함께 읽는다. 읽지 못한 강좌는 뺀다."""

        def read(course: dict[str, Any]) -> dict[str, Any] | None:
            try:
                return self.detail(course)
            except KmoocError:
                return None

        with ThreadPoolExecutor(WORKERS) as pool:
            return [c for c in pool.map(read, courses) if c is not None]

    def find(self, course_id: str) -> dict[str, Any] | None:
        course = next((c for c in self.courses() if c["id"] == course_id), None)
        return self.detail(course) if course else None

    def warm(self) -> None:
        """켜질 때 미리 받아 둔다. 처음 여는 학생이 기다리지 않게 한다."""
        if self.available:
            threading.Thread(target=self._warm, name="kmooc", daemon=True).start()

    def _warm(self) -> None:
        try:
            log.info("K-MOOC 강좌 %d개를 받았어요", len(self.courses()))
        except KmoocError as error:
            log.warning("K-MOOC 강좌를 받지 못했어요: %s", error)


kmooc = Kmooc()
