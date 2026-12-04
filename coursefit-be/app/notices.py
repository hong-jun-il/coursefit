"""학사공지. 학교 홈페이지 공지 게시판의 목록 화면을 읽어 온다.

게시판은 로그인 없이 열리고 robots.txt가 막지 않는 주소다. 학교 서버에 부담을 주지 않도록 같은 요청은
10분 동안 다시 보내지 않는다. 글 본문은 가져오지 않고, 제목을 누르면 학교 홈페이지의 원문으로 보낸다.
"""

import re
import time
from typing import Any

import httpx
from bs4 import BeautifulSoup

SITE = "https://www.hansung.ac.kr"
BOARD = f"{SITE}/bbs/hansung/2127"
# 게시판의 분류 번호. 목록 화면의 분류 링크에서 확인한 값이고, 순서도 게시판과 같다 (2026-12-03 기준).
CATEGORIES: dict[str, tuple[str, str]] = {
    "all": ("전체", ""),
    "stay": ("Stay & Study in school 장학사업", "333"),
    "hansung": ("한성공지", "334"),
    "academic": ("학사", "335"),
    "extra": ("비교과", "336"),
    "field": ("현장실습", "337"),
    "career": ("진로", "338"),
    "job": ("취업", "339"),
    "scholarship": ("장학", "346"),
    "startup": ("창업", "355"),
    "global": ("국제", "360"),
    "disease": ("감염병", "361"),
}
TTL = 600.0
ARTICLE = re.compile(r"/bbs/hansung/2127/(\d+)/artclView\.do")


class NoticeError(Exception):
    """학교 게시판을 읽지 못했다."""


def parse_list(html: str) -> list[dict[str, Any]]:
    """목록 화면의 글 줄을 읽는다. 맨 위에 고정된 글은 뺀다 (오래된 글이 섞여 있다)."""
    rows = []
    for tr in BeautifulSoup(html, "html.parser").select("table tbody tr"):
        if "notice" in (tr.get("class") or []):
            continue
        link = tr.select_one("td.td-title a[href]")
        title = tr.select_one("td.td-title strong")
        date = tr.select_one("td.td-date")
        match = ARTICLE.search(str(link["href"])) if link else None
        if not (match and title and date):
            continue
        category = tr.select_one("td.td-title .cate-name")
        author = tr.select_one("td.td-write")
        rows.append(
            {
                "id": int(match.group(1)),
                "title": title.get_text(strip=True),
                "category": category.get_text(strip=True) if category else None,
                "author": author.get_text(strip=True) if author else None,
                "date": date.get_text(strip=True).replace(".", "-"),
                "is_new": tr.select_one("td.td-title .new") is not None,
                "url": f"{BOARD}/{match.group(1)}/artclView.do",
            }
        )
    return rows


class NoticeBoard:
    def __init__(self) -> None:
        self._cache: dict[tuple[str, str], tuple[float, list[dict[str, Any]]]] = {}

    def _fetch(self, category: str, query: str) -> str:
        form = {"findClSeq": CATEGORIES[category][1], "findType": "sj", "findWord": query}
        headers = {"User-Agent": "CourseFit/0.1 (student project)"}
        response = httpx.post(f"{BOARD}/artclList.do", data=form, headers=headers, timeout=8.0, follow_redirects=True)
        response.raise_for_status()
        return response.text

    def items(self, category: str = "all", query: str = "") -> list[dict[str, Any]]:
        key = (category, query.strip())
        cached = self._cache.get(key)
        if cached and time.monotonic() - cached[0] < TTL:
            return cached[1]
        try:
            rows = parse_list(self._fetch(*key))
        except (httpx.HTTPError, ValueError) as error:
            if cached:  # 학교 서버가 잠깐 안 될 때는 지난번에 읽은 것을 보여준다
                return cached[1]
            raise NoticeError(str(error)) from error
        if len(self._cache) > 200:
            self._cache.clear()
        self._cache[key] = (time.monotonic(), rows)
        return rows


board = NoticeBoard()
