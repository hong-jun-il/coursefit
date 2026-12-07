"""스마트자기관리시스템(hsportal.hansung.ac.kr)의 비교과 프로그램 읽기.

목록 화면과 상세 화면을 읽어 Program 목록으로 만든다. 로그인 없이 열리는 화면만 읽는다.
수집 허락과 화면 구조에 대해 확인한 내용은 scripts/crawl_programs.py의 설명에 적혀 있다.

- 백엔드가 켜져 있는 동안 정해진 시각에: app/scheduler.py (결과를 DB에 저장). 운영에서 쓰는 길은 이것 하나다.
- 파싱을 손으로 확인할 때: scripts/crawl_programs.py (결과를 파일로만 저장하고 DB는 건드리지 않는다)
"""

import json
import re
import sys
import time
from dataclasses import asdict, dataclass, field
from datetime import datetime, timedelta
from pathlib import Path

import httpx
from bs4 import BeautifulSoup, Tag

BASE = "https://hsportal.hansung.ac.kr"
ALL_ENTRY = "/ko/program/all/list/all/1/1"
# 영역(메뉴)의 목록 주소. 첫 화면 메뉴에서 확인한 값이다.
CATEGORY_ENTRIES = {
    "학습역량강화": "/ko/program/1",
    "상담·심리지원": "/ko/program/6",
    "진로·취업지원": "/ko/program/7",
    "창업지원": "/ko/program/8",
    "전공역량강화": "/ko/program/37",
    "기타": "/ko/program/etc",
}
PAGE_LINK = re.compile(r"^(/ko/program/[^/]+/list/.+)/(\d+)$")
SHRINK_LIMIT = 0.5  # 수집 건수가 지난번의 이 비율 아래로 떨어지면 화면 구조가 바뀐 것으로 본다


@dataclass
class Program:
    id: int
    title: str
    url: str
    topic: str | None = None
    institution: str | None = None  # 운영 기관과 부서가 함께 들어 있다
    points: int | None = None
    kind: str | None = None  # 개인 / 팀
    capacity: int | None = None  # 무제한이면 None
    tags: list[str] = field(default_factory=list)  # 예: 인재인증
    apply_start: str | None = None
    apply_end: str | None = None
    run_start: str | None = None
    run_end: str | None = None
    categories: list[str] = field(default_factory=list)
    # --- 아래는 상세 화면에서 읽는다 ---
    category: str | None = None  # 대분류. 예: 상담·심리지원
    subcategory: str | None = None  # 소분류. 예: 상담·검사
    department: str | None = None  # 운영 부서의 세부 이름
    hashtags: list[str] = field(default_factory=list)
    target: str | None = None  # 모집대상. 예: 전체 학생
    target_grade: str | None = None  # 예: 전체 학년
    target_gender: str | None = None
    target_department: str | None = None  # 예: 전체 학과
    place: str | None = None
    summary: str | None = None  # 프로그램 목적 요약
    cover_url: str | None = None  # 대표 이미지 주소 (파일은 저장하지 않는다)
    poster_urls: list[str] = field(default_factory=list)  # 본문 속 포스터 이미지 주소
    detail_at: str | None = None  # 상세 화면을 읽은 시각. 없으면 아직 읽지 않았다


# ---------- 파싱 (네트워크 없이 테스트할 수 있다) ----------
def _text(node: Tag | None) -> str | None:
    if node is None:
        return None
    text = " ".join(node.get_text(" ", strip=True).split())
    return text or None


def _period(card: Tag, label: str) -> tuple[str | None, str | None]:
    """'신청:' 또는 '운영:' 줄에서 시작·끝 시각(ISO 8601)을 꺼낸다."""
    for row in card.select("small.date_layer"):
        if label in (_text(row.select_one(".date_title")) or ""):
            times = [t.get("datetime") for t in row.select("time[datetime]")]
            start = str(times[0]) if times else None
            end = str(times[1]) if len(times) > 1 else None
            return start, end
    return None, None


def parse_cards(soup: BeautifulSoup) -> list[Program]:
    """목록 화면의 프로그램 카드를 읽는다. 조회수와 현재 신청 인원은 날마다 바뀌므로 담지 않는다."""
    programs: list[Program] = []
    for card in soup.select('div[data-module="eco"][data-role="item"]'):
        link = card.select_one("a[data-idx]")
        title = _text(card.select_one(".title"))
        if link is None or not title or not str(link.get("data-idx", "")).isdigit():
            continue
        label = _text(card.select_one("label")) or ""
        points = re.search(r"p\s*(\d+)", label)
        progress = _text(card.select_one(".info_signin .progress")) or ""
        capacity = re.search(r"/\s*(\d+)", progress)
        apply_start, apply_end = _period(card, "신청")
        run_start, run_end = _period(card, "운영")
        programs.append(
            Program(
                id=int(str(link["data-idx"])),
                title=title,
                # 어느 목록에서 봤는지에 따라 주소가 달라지므로 전체 목록 기준 주소로 맞춘다.
                url=f"{BASE}/ko/program/all/view/{link['data-idx']}",
                topic=_text(card.select_one("small.topic")),
                institution=_text(card.select_one("span.institution")),
                points=int(points.group(1)) if points else None,
                kind=_text(card.select_one(".info_signin .type")),
                capacity=int(capacity.group(1)) if capacity else None,
                tags=[t for t in (_text(i) for i in card.select("i.excellent")) if t],
                apply_start=apply_start,
                apply_end=apply_end,
                run_start=run_start,
                run_end=run_end,
            )
        )
    return programs


LIST_FIELDS = ("title", "topic", "institution", "points", "apply_start", "apply_end", "run_start", "run_end")
DETAIL_FIELDS = (
    "category",
    "subcategory",
    "department",
    "hashtags",
    "target",
    "target_grade",
    "target_gender",
    "target_department",
    "place",
    "summary",
    "cover_url",
    "poster_urls",
    "detail_at",
)
COVER_URL = re.compile(r"url\(\s*['\"]?([^'\")]+)")


def _absolute(path: str | None) -> str | None:
    if not path:
        return None
    return path if path.startswith("http") else f"{BASE}{path}"


def _labeled(box: Tag, label: str) -> str | None:
    """'학년/성별'처럼 이름표만 있고 따로 구분되는 class가 없는 줄의 값을 찾는다."""
    for row in box.select("div.title li"):
        if label in (_text(row.select_one("label")) or ""):
            return _text(row.select_one("span"))
    return None


def parse_detail(soup: BeautifulSoup) -> dict[str, object]:
    """상세 화면에서 대상, 분류, 장소, 요약, 이미지 주소를 읽는다. 없는 칸은 None이나 빈 목록으로 둔다."""
    box = soup.select_one('div[data-module="eco"][data-role="itemview"]')
    if box is None:
        return {}
    grade_gender = (_labeled(box, "학년/성별") or "").split("/")
    category = box.select_one(".info .category")
    levels = [part.strip() for part in category.get_text("|", strip=True).split("|")] if category else []
    levels = [part for part in levels if part]
    department = box.select_one(".info .department span.sub")
    place = box.select_one(".info i.fa-map-marker")
    summary = box.select_one(".abstract .text")
    cover = box.select_one("div.cover[style]")
    cover_match = COVER_URL.search(str(cover["style"])) if cover else None
    posters = [str(img["src"]) for img in soup.select('div.description [data-role="wysiwyg-content"] img[src]')]
    return {
        "category": levels[0] if levels else None,
        "subcategory": levels[1] if len(levels) > 1 else None,
        "department": _text(department),
        "hashtags": [t.lstrip("#") for t in (_text(a) for a in box.select("li.tag a")) if t],
        "target": _text(box.select_one("li.target span")),
        "target_grade": grade_gender[0].strip() or None,
        "target_gender": grade_gender[1].strip() if len(grade_gender) > 1 else None,
        "target_department": _text(box.select_one("div.title li.department span")),
        "place": _text(place.find_next_sibling("span")) if place else None,
        "summary": summary.get_text("\n", strip=True) or None if summary else None,
        "cover_url": _absolute(cover_match.group(1)) if cover_match else None,
        "poster_urls": [url for url in (_absolute(src) for src in posters) if url],
    }


def find_page_links(soup: BeautifulSoup, current_path: str) -> dict[int, str]:
    """화면 안의 쪽 번호 링크를 찾는다. {쪽 번호: 주소}.

    목록 화면에는 다른 필터로 가는 링크도 같은 모양이라, 끝 숫자만 다른 링크가 2개 이상인 묶음을 쪽 넘김으로 본다.
    지금 보고 있는 주소와 앞부분이 같은 묶음이 있으면 그것을 먼저 쓴다.
    """
    groups: dict[str, dict[int, str]] = {}
    for a in soup.select("a[href]"):
        m = PAGE_LINK.match(str(a["href"]))
        if m:
            groups.setdefault(m.group(1), {})[int(m.group(2))] = str(a["href"])
    here = PAGE_LINK.match(current_path)
    if here and len(groups.get(here.group(1), {})) > 1:
        return groups[here.group(1)]
    paged = [g for g in groups.values() if len(g) > 1]
    return max(paged, key=len) if paged else {}


# ---------- 수집 ----------
class Fetcher:
    """천천히, 신원을 밝히고, 실패하면 간격을 늘려 다시 시도한다."""

    def __init__(self, delay: float, contact: str) -> None:
        self.delay = delay
        self.client = httpx.Client(
            base_url=BASE,
            timeout=20,
            follow_redirects=True,
            headers={"User-Agent": f"coursefit-program-crawler/0.1 ({contact})"},
        )
        self._last = 0.0

    def get(self, path: str) -> BeautifulSoup:
        for attempt in range(3):
            wait = self.delay * (2**attempt) - (time.monotonic() - self._last)
            if wait > 0:
                time.sleep(wait)
            self._last = time.monotonic()
            try:
                res: httpx.Response = self.client.get(path)
                res.raise_for_status()
                return BeautifulSoup(res.text, "html.parser")
            except Exception as error:  # 마지막 시도에서 다시 던진다
                if attempt == 2:
                    raise
                print(f"  다시 시도 {attempt + 1}/2: {path} ({error})", file=sys.stderr)
        raise AssertionError("도달하지 않는다")


def crawl_list(fetcher: Fetcher, entry: str, max_pages: int) -> list[Program]:
    """목록 하나를 첫 쪽부터 끝까지 읽는다. 새 프로그램이 없는 쪽을 만나면 멈춘다."""
    seen: dict[int, Program] = {}
    path, page = entry, 1
    while page <= max_pages:
        soup = fetcher.get(path)
        fresh = [p for p in parse_cards(soup) if p.id not in seen]
        if not fresh:
            break
        seen.update({p.id: p for p in fresh})
        links = find_page_links(soup, path)
        page += 1
        if page not in links:
            break
        path = links[page]
    return list(seen.values())


def _same(old: object, new: object) -> bool:
    """두 값이 같은지. 시각은 표기가 달라도 같은 순간이면 같다고 본다."""
    if old == new:
        return True
    if isinstance(old, str) and isinstance(new, str):
        try:
            return datetime.fromisoformat(old) == datetime.fromisoformat(new)
        except ValueError:
            return False
    return False


def reuse_detail(program: Program, previous: dict[int, dict]) -> bool:
    """지난번에 상세 화면을 읽었고 목록의 값이 그대로면, 그때 읽은 값을 그대로 쓴다."""
    old = previous.get(program.id)
    if not old or not old.get("detail_at"):
        return False
    if any(not _same(old.get(name), getattr(program, name)) for name in LIST_FIELDS):
        return False
    for name in DETAIL_FIELDS:
        setattr(program, name, old.get(name, getattr(program, name)))
    return True


def crawl_details(fetcher: Fetcher, programs: list[Program], previous: dict[int, dict], now: datetime) -> int:
    """상세 화면을 읽어 채운다. 한 건이 실패해도 나머지는 계속한다. 돌려주는 값: 새로 읽은 건수."""
    read = 0
    for program in programs:
        if reuse_detail(program, previous):
            continue
        try:
            detail = parse_detail(fetcher.get(f"/ko/program/all/view/{program.id}"))
        except Exception as error:
            print(f"  상세 화면을 읽지 못함: {program.id} ({error})", file=sys.stderr)
            continue
        if not detail:
            print(f"  상세 화면의 모양이 다름: {program.id}", file=sys.stderr)
            continue
        for name, value in detail.items():
            setattr(program, name, value)
        program.detail_at = now.isoformat(timespec="seconds")
        read += 1
    return read


def crawl(fetcher: Fetcher, max_pages: int) -> list[Program]:
    programs = {p.id: p for p in crawl_list(fetcher, ALL_ENTRY, max_pages)}
    print(f"전체 목록 {len(programs)}건")
    for name, entry in CATEGORY_ENTRIES.items():
        found = crawl_list(fetcher, entry, max_pages)
        for p in found:
            programs.setdefault(p.id, p).categories.append(name)
        print(f"{name} {len(found)}건")
    return sorted(programs.values(), key=lambda p: p.id)


def load_previous(out: Path) -> dict[int, dict]:
    if not out.exists():
        return {}
    return {row["id"]: row for row in json.loads(out.read_text())["programs"]}


# ---------- 저장 ----------
def keep_recent(programs: list[Program], since_days: int, now: datetime) -> list[Program]:
    """운영이 끝난 지 오래된 프로그램은 뺀다. 끝나는 날을 모르면 남긴다."""
    cutoff = now - timedelta(days=since_days)
    return [p for p in programs if not p.run_end or datetime.fromisoformat(p.run_end) >= cutoff]


def save(programs: list[Program], out: Path, now: datetime) -> str:
    """바뀐 것이 있을 때만 파일을 쓴다. 돌려주는 값: written / unchanged / refused."""
    rows = [asdict(p) for p in programs]
    previous = json.loads(out.read_text())["programs"] if out.exists() else None
    if previous == rows:
        return "unchanged"
    if previous and len(rows) < len(previous) * SHRINK_LIMIT:
        return "refused"
    payload = {
        "meta": {
            "source": f"{BASE}/ko/program/all",
            "note": "로그인 없이 보이는 목록 화면과 상세 화면에서 읽은 값이다. "
            "본문, 연락처, 조회수, 현재 신청 인원은 담지 않았고 이미지는 주소만 담았다.",
            "updated_at": now.isoformat(timespec="seconds"),
            "count": len(rows),
        },
        "programs": rows,
    }
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(payload, ensure_ascii=False, indent=1) + "\n")
    return "written"
