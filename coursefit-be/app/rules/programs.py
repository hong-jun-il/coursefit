"""비교과 프로그램 목록. 지금 신청할 수 있는지와 마감까지 남은 날을 계산한다."""

from datetime import datetime, timedelta, timezone
from typing import Any

KST = timezone(timedelta(hours=9))
CLOSING_DAYS = 7  # 마감이 이 날수 안에 들어오면 '마감 임박'으로 본다
FILTERS = ("open", "closing", "saved")


def _at(value: str | None) -> datetime | None:
    return datetime.fromisoformat(value) if value else None


def is_open(program: dict[str, Any], now: datetime) -> bool:
    """신청 기간 안인지. 기간을 모르는 프로그램은 신청할 수 있다고 하지 않는다."""
    start, end = _at(program["apply_start"]), _at(program["apply_end"])
    return start is not None and end is not None and start <= now <= end


def d_day(program: dict[str, Any], now: datetime) -> int | None:
    """신청 마감까지 남은 날 (오늘 마감이면 0). 날짜는 한국 시간으로 센다."""
    end = _at(program["apply_end"])
    if end is None:
        return None
    return (end.astimezone(KST).date() - now.astimezone(KST).date()).days


def calendar_term(day: datetime) -> tuple[int, int]:
    """그 날이 속한 달력 학기 (연도, 학기). 3~8월은 1학기, 9~12월은 2학기, 1~2월은 앞 해의 2학기로 본다."""
    local = day.astimezone(KST)
    if local.month <= 2:
        return local.year - 1, 2
    return local.year, 1 if local.month <= 8 else 2


def saved_points(programs: list[dict[str, Any]], saved: set[int], now: datetime, term_cap: int) -> dict[str, int]:
    """담아 둔 프로그램을 마치면 받을 포인트와 그 건수.

    - 운영이 이미 끝난 프로그램은 세지 않는다. 받았다면 이수 포인트에 들어 있을 것이기 때문이다.
    - 한 학기에 인정되는 포인트에는 상한이 있어서, 운영 시작일이 같은 학기인 것끼리 묶어 상한에서 자른다.
    """
    by_term: dict[tuple[int, int] | None, int] = {}
    count = 0
    for p in programs:
        end = _at(p.get("run_end"))
        if p["id"] not in saved or not p.get("points") or (end is not None and end < now):
            continue
        start = _at(p.get("run_start"))
        key = calendar_term(start) if start else None
        by_term[key] = by_term.get(key, 0) + p["points"]
        count += 1
    return {"points": sum(min(term_cap, total) for total in by_term.values()), "count": count}


def detail(program: dict[str, Any], now: datetime, saved: bool) -> dict[str, Any]:
    """상세 화면에 보여줄 한 건. 대상은 제한이 있을 때만 학년·학과를 덧붙인다."""
    limits = [
        value
        for value in (program.get("target_grade"), program.get("target_gender"), program.get("target_department"))
        if value and not value.startswith("전체")
    ]
    posters = program.get("poster_urls") or []
    return {
        "id": program["id"],
        "title": program["title"],
        "url": program["url"],
        "topic": program.get("topic"),
        "institution": program.get("institution"),
        "department": program.get("department"),
        "category": program.get("category"),
        "subcategory": program.get("subcategory"),
        "points": program["points"],
        "apply_end": program["apply_end"],
        "run_start": program["run_start"],
        "run_end": program["run_end"],
        "place": program.get("place"),
        "target": program.get("target"),
        "target_limits": limits,
        "summary": program.get("summary"),
        "hashtags": program.get("hashtags") or [],
        # 위쪽에 작게 보여줄 그림과, 크게 볼 포스터. 한쪽만 있으면 그것을 양쪽에 쓴다.
        "cover_url": program.get("cover_url") or (posters[0] if posters else None),
        "poster_url": posters[0] if posters else program.get("cover_url"),
        "open": is_open(program, now),
        "d_day": d_day(program, now),
        "saved": saved,
    }


def listing(programs: list[dict[str, Any]], now: datetime, saved: set[int], only: str = "open") -> list[dict[str, Any]]:
    """화면에 보여줄 목록. 마감이 빠른 순으로 놓는다."""
    rows = []
    for p in programs:
        opened, left = is_open(p, now), d_day(p, now)
        if only == "saved":
            keep = p["id"] in saved
        elif only == "closing":
            keep = opened and left is not None and left <= CLOSING_DAYS
        else:
            keep = opened
        if not keep:
            continue
        rows.append(
            {
                "id": p["id"],
                "title": p["title"],
                "url": p["url"],
                "institution": p["institution"],
                "points": p["points"],
                "apply_end": p["apply_end"],
                "run_start": p["run_start"],
                "run_end": p["run_end"],
                "open": opened,
                "d_day": left,
                "saved": p["id"] in saved,
            }
        )
    return sorted(rows, key=lambda r: (r["apply_end"] or "9999", r["id"]))
