"""종정시의 공개 강의시간표에서 한 학기의 강의를 받는다. 로그인하지 않는다.

받은 값은 app/lectures.py의 build가 읽는 모양이다. 여기서는 바꾸거나 저장하지 않는다.
전공 목록을 한 번 받고, 전공마다 한 번씩 강의를 받는다. 요청 사이를 쉬고, 신원을 밝힌 User-Agent를 쓴다.
학교가 요청을 막으면 다시 시도하지 않고 멈춘다 (CrawlBlocked). 우회하지 않는다.
응답에 있던 칸이 없어지면 화면 구조가 바뀐 것으로 보고 멈춘다. 값이 빈 것과는 다르다 (빈 값은 정상일 수 있다).
"""

import re
import time
from collections.abc import Callable
from typing import Any
from xml.etree import ElementTree

import httpx

URL = "https://info.hansung.ac.kr/jsp/haksa/siganpyo_aui_data.jsp"
DELAY = 2.0
TRIES = 3
FIELDS = (
    "kwamokcode",
    "kwamokname",
    "isugubun",
    "hakjum",
    "juya",
    "bunban",
    "haknean",
    "haknean_limit",
    "prof",
    "classroom",
    "plan",
    "bigo",
    "kwamok_gubun",
)


class CrawlFailed(Exception):
    """강의시간표를 끝까지 받지 못했다. 받다 만 것은 쓰지 않는다."""


class CrawlBlocked(CrawlFailed):
    """학교가 요청을 막았다. 다시 시도하지 않는다."""


def parse(body: bytes) -> ElementTree.Element:
    """응답(EUC-KR XML)을 읽는다. 막혔을 때는 200으로 안내 화면(HTML)이 온다."""
    if b"Request Rejected" in body:
        raise CrawlBlocked("학교가 요청을 막았습니다.")
    try:
        text = body.decode("cp949").strip()  # EUC-KR에 없는 글자도 들어 있는 확장판
        root = ElementTree.fromstring(re.sub(r"^<\?xml[^>]*\?>", "", text))
    except (UnicodeDecodeError, ElementTree.ParseError) as error:
        raise CrawlFailed(f"응답을 읽지 못했습니다: {error}") from error
    if root.tag not in ("root", "rows"):  # 전공 목록은 root, 강의 목록은 rows로 온다
        raise CrawlFailed(f"강의시간표가 아닌 응답이 왔습니다: <{root.tag}>")
    return root


def _text(node: ElementTree.Element, tag: str) -> str:
    return (node.findtext(tag) or "").strip()


def _require(nodes: list[ElementTree.Element], tags: tuple[str, ...], where: str) -> None:
    """모든 줄에 칸이 있는지 본다. 학교는 값이 비어도 칸은 보낸다."""
    for tag in tags:
        missing = sum(node.find(tag) is None for node in nodes)
        if missing:
            raise CrawlFailed(f"응답에 {tag} 칸이 없습니다. ({where} {len(nodes)}줄 중 {missing}줄)")


class Fetcher:
    def __init__(self, contact: str, delay: float = DELAY, transport: httpx.BaseTransport | None = None) -> None:
        self.delay = delay
        self.client = httpx.Client(
            timeout=20, transport=transport, headers={"User-Agent": f"CourseFit/0.1 ({contact})"}
        )
        self._last = -delay

    def post(self, form: dict[str, str], query: dict[str, str] | None = None) -> ElementTree.Element:
        for attempt in range(TRIES):
            wait = self.delay * 2**attempt - (time.monotonic() - self._last)
            if wait > 0:
                time.sleep(wait)
            self._last = time.monotonic()
            try:
                response = self.client.post(URL, params=query, data=form)
                if response.status_code in (401, 403, 429):
                    raise CrawlBlocked(f"학교가 요청을 막았습니다. (HTTP {response.status_code})")
                response.raise_for_status()
                return parse(response.content)
            except httpx.HTTPError as error:
                if attempt == TRIES - 1:
                    raise CrawlFailed(
                        f"{TRIES}번 요청했지만 받지 못했습니다. ({type(error).__name__}, {form})"
                    ) from error
        raise AssertionError("도달하지 않는다")


def crawl(fetcher: Fetcher, term: str, progress: Callable[[str], None] = lambda _: None) -> dict[str, Any]:
    """한 학기("2026-2")의 강의 전체. 하나라도 받지 못하면 CrawlFailed. 아직 안 나온 학기는 majors가 비어 있다."""
    if not re.fullmatch(r"\d{4}-[12]", term):
        raise ValueError(f"정규 학기가 아니에요: {term}")
    key = term.replace("-", "")
    root = fetcher.post({"syearhakgi": key}, {"gubun": "jungonglist"})
    items = list(root.iter("item"))
    _require(items, ("tcd", "tnm"), "전공 목록")
    majors = [
        # 이름 앞에 "[단과대]" 같은 머리말이 붙어 오면 뗀다
        {"code": _text(item, "tcd"), "name": re.sub(r"^\[[^\]]*\]\s*", "", _text(item, "tnm"))}
        for item in items
        if _text(item, "tcd")
    ]
    out = []
    for i, major in enumerate(majors, 1):
        progress(f"{i}/{len(majors)} {major['name']}")
        answer = fetcher.post({"gubun": "history", "syearhakgi": key, "sjungong": major["code"]})
        rows = list(answer.iter("row"))
        _require(rows, FIELDS, major["name"])
        courses = [{name: _text(row, name) for name in FIELDS} for row in rows]
        out.append({**major, "courses": courses})
    return {"semester": term, "majors": out}
