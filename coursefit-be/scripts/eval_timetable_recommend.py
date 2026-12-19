"""시간표 추천을 여러 트랙의 가상 학생으로 돌려 보고 결과를 적는다 (개발용).

    uv run python scripts/eval_timetable_recommend.py [학기] [--detail]

가상 학생은 편성표대로 지난 학기를 들은 것으로 만든다. 실제 학생 정보가 아니다.
보는 것: 걸린 시간, 나온 시간표 수, 꼭 지킬 조건을 지켰는지, 남은 학점이 졸업요건 판정과 같은지.
"""

import sys
import time
from itertools import pairwise
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.catalog import CATEGORY_KO, Catalog, get_catalog, ipp_only, norm
from app.models import Program, Student, TakenCourse
from app.rules import timetable_recommend as rec
from app.rules.graduation import check
from app.rules.timetable import overlaps
from app.store import store

DAYS = "월화수목금토일"
# (1트랙, 2트랙, 이수 유형). 단과대마다 고르고, 단과대를 넘는 조합도 넣는다
CASES = [
    ("eng-4889", "eng-4896", "conv1"),
    ("eng-4910", "eng-4903", "conv1"),
    ("eng-4917", "eng-4924", "conv1"),
    ("eng-4994", "sclscn-5338", "conv1"),
    ("sclscn-5330", "sclscn-5346", "conv1"),
    ("sclscn-5297", "sclscn-5305", "conv1"),
    ("sclscn-5262", "hmnart-5579", "conv1"),
    ("hmnart-5615", "hmnart-5622", "conv1"),
    ("hmnart-5636", "design-5147", "conv1"),
    ("design-5112", "design-5105", "conv1"),
    ("design-5175", "eng-4889", "conv1"),
    ("crecon-2779", None, "intensive"),
    ("crecon-2789", "eng-4896", "conv2"),
    ("hmnart-5657", None, "intensive"),
]
AREAS = ["인문학적 상상력", "사회과학적 상상력", "과학기술 상상력"]


def virtual(catalog: Catalog, t1: str, t2: str | None, kind: str, year: int, term: str) -> Student:
    """편성표를 따라 지난 학기를 들은 year학년 2학기(또는 1학기) 학생. 전공선택은 셋에 하나를 건너뛴다."""
    cal_year, cal_term = (int(x) for x in term.split("-"))
    cohort = cal_year - (year - 1)
    courses: list[TakenCourse] = []
    load: dict[tuple[int, int], float] = {}

    def add(y: int, s: int, **kw: Any) -> bool:
        if load.get((y, s), 0) + kw["credits"] > 18:
            return False
        load[(y, s)] = load.get((y, s), 0) + kw["credits"]
        courses.append(TakenCourse(grade="B+", taken_year=cohort + y - 1, taken_term=s, **kw))
        return True

    past = [(y, s) for y in range(1, year + 1) for s in (1, 2) if (y, s) < (year, cal_term)]
    rule = catalog.liberal_rule(cohort) or {}
    for n, c in enumerate(rule.get("basic_courses", [])):
        if (1, n % 2 + 1) in past:
            add(1, n % 2 + 1, code=None, name=c["name"], credits=c["credits"], category="교필", liberal_group="basic")
    for n, area in enumerate(AREAS[: max(0, year - 1)]):
        add(n // 2 + 1, n % 2 + 1, code=None, name=f"선택필수교양 {n + 1}", credits=3, category="선필교",
            liberal_group="selective", liberal_area=area)  # fmt: skip
    skipped = 0
    for slot, unit in ((1, t1), (2, t2)):
        for r in catalog.unit_courses(unit) if unit else []:
            when = (r["year"] or 1, r["semester"] or 1)
            if when not in past or ipp_only(r):
                continue
            if r["category"] == "elective":
                skipped += 1
                if skipped % 3 == 0:
                    continue
            if any((r["code"] and c.code == r["code"]) or norm(c.name) == norm(r["name"]) for c in courses):
                continue
            add(*when, code=r["code"], name=r["name"], credits=r["credits"], category=CATEGORY_KO[r["category"]],
                slot=slot)  # fmt: skip
    admission = next(a["id"] for a in catalog.admission_units.values() if t1 in a["unit_ids"])
    return Student(
        id=f"v{t1}{year}", name="가상", cohort=cohort, admission_unit_id=admission, year=year, term=cal_term,
        calendar_year=cal_year, calendar_term=cal_term, courses=courses,
        program=Program(type=kind, track1=t1, track2=t2, status="confirmed"),
    )  # fmt: skip


def verify(student: Student, catalog: Catalog, need: dict[str, Any], options: rec.Options, result: dict) -> list[str]:
    """꼭 지킬 조건과, 남은 학점이 졸업요건 판정과 같은지."""
    bad = []
    sections = result["sections"]
    if result["credits"] > options.cap:
        bad.append("최대 학점 초과")
    if len({norm(s["name"]) for s in sections}) != len(sections):
        bad.append("같은 과목 두 번")
    for a, b in ((a, b) for i, a in enumerate(sections) for b in sections[i + 1 :]):
        if overlaps(a["times"], b["times"]):
            bad.append(f"겹침 {a['name']} / {b['name']}")
    if any(overlaps(s["times"], options.blocked) for s in sections):
        bad.append("빼고 싶은 시간에 걸림")
    if any(s["code"] in need["taken"] or norm(s["name"]) in need["taken"] for s in sections if not s["must"]):
        bad.append("이미 들은 과목")
    year, half = student.calendar_year, student.calendar_term
    added = [
        TakenCourse(
            code=s["code"],
            name=s["name"],
            credits=s["credits"],
            category=s["category"] or "일선",
            slot=s["slot"],
            liberal_group={"교필": "basic", "선필교": "selective", "일교": "free"}.get(s["category"] or ""),
            taken_year=year,
            taken_term=half,
            state="in_progress",
        )  # fmt: skip
        for s in sections
    ]
    past = [c for c in student.courses if (c.taken_year, c.taken_term) != (year, half)]
    after = check(student, catalog, courses=[*past, *added])["remaining_credits"]
    if after != result["remaining"]:
        bad.append(f"남은 학점 {result['remaining']} ≠ 판정 {after}")
    return bad


def show(result: dict) -> str:
    def when(s: dict) -> str:
        return " ".join(f"{DAYS[t['day']]}{t['start'] // 60}:{t['start'] % 60:02d}" for t in s["times"]) or "온라인"

    rows = [
        f"      {s['category'] or '-':4} {str(s['slot']) + '트랙' if s['slot'] else '    '} {s['credits']:.0f}학점 "
        f"{s['name']} {s['section']} [{when(s)}]"
        for s in result["sections"]
    ]
    return "\n".join(rows)


def main() -> None:
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    detail = "--detail" in sys.argv
    term = args[0] if args else store.lecture_terms()[0]
    catalog = get_catalog()
    rows = store.lectures(term)
    print(f"{term}: 분반 {len(rows)}개, 과목 {len({r['code'] for r in rows})}개\n")
    times, counts, problems = [], [], 0
    for t1, t2, kind in CASES:
        for year in (2, 3, 4):
            student = virtual(catalog, t1, t2, kind, year, term)
            need = rec.needs(student, catalog, term)
            for label, options in (
                ("기본", rec.Options(cap=18)),
                ("금요일 빼기", rec.Options(cap=18, blocked=[{"day": 4, "start": 0, "end": 1440}])),
            ):
                began = time.perf_counter()
                courses, _ = rec.candidates(student, catalog, rows, need, options)
                results = rec.recommend(courses, need, options)
                took = time.perf_counter() - began
                times.append(took)
                counts.append(len(results))
                bad = [b for r in results for b in verify(student, catalog, need, options, r)]
                problems += len(bad)
                names = f"{catalog.unit_name(t1)} + {catalog.unit_name(t2) or '없음'}"
                top = results[0] if results else None
                differ = [
                    len({s["code"] for s in a["sections"]} ^ {s["code"] for s in b["sections"]})
                    for a, b in pairwise(results)
                ]
                print(
                    f"{names} {year}학년 [{label}] 남은 {need['remaining']:.0f}학점, 후보 {len(courses)}과목 "
                    f"{sum(len(c.sections) for c in courses)}분반 → {len(results)}개, {took * 1000:.0f}ms"
                    + (
                        f" | 1위 {top['credits']:.0f}학점 주{len(top['days'])}일 빈 시간 {top['gap']}분 "
                        f"남은 {top['remaining']:.0f} | 꼴찌 {results[-1]['credits']:.0f}학점 "
                        f"주{len(results[-1]['days'])}일 빈 {results[-1]['gap']}분 "
                        f"| 이웃끼리 다른 과목 {sum(differ) / max(1, len(differ)):.1f}개"
                        f"{'' if all(r['exact'] for r in results) else ' | 시간 안에 못 끝낸 것 있음'}"
                        if top
                        else ""
                    )
                    + (f" | 문제: {bad[:3]}" if bad else "")
                )
                if detail and top and label == "기본":
                    print(show(top))
    times.sort()
    print(
        f"\n{len(times)}번: 평균 {sum(times) / len(times) * 1000:.0f}ms, 중간 {times[len(times) // 2] * 1000:.0f}ms, "
        f"가장 느린 것 {times[-1] * 1000:.0f}ms | 시간표 수 평균 {sum(counts) / len(counts):.1f}, "
        f"가장 적은 것 {min(counts)} | 조건을 어긴 것 {problems}건"
    )


if __name__ == "__main__":
    main()
