"""로컬 개발 DB에 가상 선배 로드맵을 넣고 뺀다. 화면을 볼 때만 쓴다.

    uv run python scripts/mock_seniors.py            # 넣는다 (이미 있는 선배는 그대로 둔다)
    uv run python scripts/mock_seniors.py --remove   # 모두 지운다

내 컴퓨터의 DB가 아니면 돌지 않는다. 학번 자리는 "mock-01"처럼 적어서, 실제 학번과 겹치지 않고 로그인할 수도 없다.
"""

import random
import sys
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from sqlalchemy import delete, insert, select  # noqa: E402

from app import db  # noqa: E402
from app.catalog import get_catalog  # noqa: E402
from app.rules import seniors  # noqa: E402
from app.rules.progress import term_index  # noqa: E402
from app.store import store  # noqa: E402

PREFIX = "mock-"
WEB, BIG, DIGITAL = "eng-4910", "eng-4896", "eng-4903"
TAG = {"basic": "전공기초", "required": "전공필수", "elective": "전공선택"}
NO_CAREER: dict[str, Any] = {}
# (입학 연도, 1트랙, 2트랙, 지금 학년, 학기, 진로, 진로 내용)
PEOPLE: list[tuple[int, str, str, int, int, str, dict[str, Any]]] = [
    (2020, WEB, BIG, 4, 2, "취업", {"company": "가상모아페이", "role": "백엔드 개발자"}),
    (2020, WEB, BIG, 4, 2, "취업", {"company": "가상누리랩스", "role": "프런트엔드 개발자"}),
    (2020, BIG, WEB, 4, 2, "취업", {"company": "가상한결시스템", "role": "데이터 엔지니어"}),
    (2020, WEB, BIG, 4, 2, "진학", {"school": "가상대학교 대학원", "major": "인공지능"}),
    (2021, WEB, BIG, 4, 2, "기타", {"note": "창업"}),
    (2021, WEB, BIG, 4, 2, "재학 중", NO_CAREER),
    (2021, BIG, WEB, 4, 2, "재학 중", NO_CAREER),
    (2021, WEB, BIG, 4, 1, "재학 중", NO_CAREER),
    (2022, WEB, BIG, 4, 1, "재학 중", NO_CAREER),
    (2022, BIG, WEB, 3, 2, "재학 중", NO_CAREER),
    (2023, WEB, BIG, 3, 1, "재학 중", NO_CAREER),
    (2021, WEB, DIGITAL, 4, 2, "취업", {"company": "가상픽셀웍스", "role": "웹 개발자"}),
    (2021, WEB, DIGITAL, 4, 2, "재학 중", NO_CAREER),
    (2022, DIGITAL, BIG, 4, 1, "재학 중", NO_CAREER),
]
# 컴퓨터공학부가 아닌 선배: (소속, 입학 연도, 1트랙이나 전공, 2트랙, 지금 학년, 학기, 진로, 진로 내용, 저장 수)
OTHERS: list[tuple[str, int, str, str | None, int, int, str, dict[str, Any], int]] = [
    ("au-design-ICT디자인학부", 2020, "design-5175", "design-5147", 4, 2, "취업",
     {"company": "가상오렌지스튜디오", "role": "UX 디자이너"}, 10),
    ("au-sclscn-사회과학부", 2020, "sclscn-5330", "sclscn-5338", 4, 2, "취업",
     {"company": "가상바른유통", "role": "마케터"}, 8),
    ("au-hmnart-크리에이티브인문학부", 2020, "hmnart-5615", "hmnart-5622", 4, 2, "취업",
     {"company": "가상시립도서관", "role": "사서"}, 6),
    ("au-crecon-2779", 2022, "crecon-2779", None, 4, 1, "재학 중", {}, 6),
    ("au-sclscn-사회과학부", 2021, "sclscn-5346", "sclscn-5283", 4, 2, "취업",
     {"company": "가상한빛회계", "role": "회계 담당"}, 5),
    ("au-design-글로벌패션산업학부", 2021, "design-5105", "design-5112", 4, 2, "취업",
     {"company": "가상룩앤룸", "role": "패션 MD"}, 5),
    ("au-eng-기계전자공학부", 2020, "eng-4917", "eng-4924", 4, 2, "취업",
     {"company": "가상코어칩스", "role": "회로 설계"}, 4),
    ("au-crecon-2789", 2021, "crecon-2789", None, 4, 2, "진학",
     {"school": "가상대학교 대학원", "major": "정보보호"}, 4),
    ("au-eng-산업시스템공학부", 2021, "eng-4994", "eng-5022", 4, 2, "재학 중", {}, 3),
    ("au-hmnart-크리에이티브인문학부", 2022, "hmnart-5579", "hmnart-5643", 3, 2, "재학 중", {}, 3),
    ("au-sclscn-사회과학부", 2022, "sclscn-5297", "sclscn-5305", 3, 2, "재학 중", {}, 2),
    ("au-design-5182", 2021, "design-5182", None, 4, 2, "기타", {"note": "창업"}, 2),
    ("au-design-ICT디자인학부", 2023, "design-5133", "design-5168", 3, 1, "재학 중", {}, 1),
    ("au-hmnart-5664", 2022, "hmnart-5664", None, 4, 1, "재학 중", {}, 0),
]  # fmt: skip
# 학기 순번(1학년 1학기가 0)마다 많이 하는 활동과 그 비율. 단과대마다 다르다
Acts = dict[int, list[tuple[str, str, str | None, float]]]
ACTIVITIES: dict[str, Acts] = {
    "eng": {
        2: [("교외", "가상 앱 개발 동아리", "동아리", 0.5)],
        3: [("비교과", "가상 교내 해커톤", None, 0.4)],
        4: [("자격증", "SQLD", None, 0.6), ("비교과", "가상 직무 멘토링", None, 0.4)],
        5: [("자격증", "정보처리기사", None, 0.6), ("비교과", "가상 교내 해커톤", None, 0.5)],
        6: [("교외", "가상 하계 인턴십", "인턴십", 0.5), ("자격증", "정보처리기사", None, 0.4)],
        7: [("교외", "가상 IT 기업 인턴", "인턴십", 0.5), ("비교과", "가상 캡스톤 경진대회", None, 0.6)],
    },
    "design": {
        3: [("교외", "가상 디자인 공모전", "공모전", 0.6)],
        5: [("자격증", "컬러리스트기사", None, 0.5), ("비교과", "가상 포트폴리오 특강", None, 0.6)],
        6: [("교외", "가상 스튜디오 인턴", "인턴십", 0.6)],
        7: [("비교과", "가상 졸업 전시", None, 0.8)],
    },
    "sclscn": {
        3: [("교외", "가상 마케팅 공모전", "공모전", 0.6)],
        4: [("자격증", "컴퓨터활용능력 1급", None, 0.6)],
        5: [("자격증", "ADsP", None, 0.5), ("비교과", "가상 취업 캠프", None, 0.5)],
        6: [("교외", "가상 기업 인턴", "인턴십", 0.6)],
    },
    "hmnart": {
        2: [("교외", "가상 독서 동아리", "동아리", 0.6)],
        4: [("비교과", "가상 글쓰기 클리닉", None, 0.6)],
        5: [("교외", "토익 스피킹", "어학", 0.6)],
        6: [("교외", "가상 기관 실습", "인턴십", 0.6)],
    },
}
ACTIVITIES["crecon"] = ACTIVITIES["eng"]
# 후배에게 한마디: 조언 한 줄 (40자까지). 선배마다 돌아가며 쓴다
WORDS = [
    "공부한 내용을 블로그에 남기면 취업할 때 다 쓰여요",
    "앱을 직접 출시해 보세요. 면접에서 제일 많이 물어봤어요",
    "동아리에서 서비스를 오래 운영해 보세요",
    "가고 싶은 연구실은 3학년 때 미리 찾아가 보세요",
    "자격증은 3학년 겨울방학에 몰아서 따는 게 편했어요",
    "해커톤은 한 번만 나가 봐도 배우는 게 많아요",
    "포트폴리오는 학기마다 하나씩 쌓아 두세요",
    "인턴은 방학 때 하고, 학기 중에는 학점을 챙기세요",
    "전공 수업 과제를 그대로 포트폴리오로 만들었어요",
    "2학년 때 진로를 한 번 정해 보면 과목 고르기가 쉬워져요",
]


def courses_of(track1: str, track2: str | None) -> dict[int, list[dict[str, Any]]]:
    """학기 순번마다 두 트랙의 편성 과목. 같은 과목은 한 번만 넣는다."""
    out: dict[int, dict[str, dict[str, Any]]] = {}
    for unit in (u for u in (track1, track2) if u):
        for c in get_catalog().curriculum[unit]:
            row = {
                "lane": "교과",
                "name": c["name"],
                "tag": TAG[c["category"]],
                "code": c["code"],
                "credits": c["credits"],
                "unit_id": unit,
            }
            out.setdefault(term_index(c["year"], c["semester"]), {}).setdefault(c["code"], row)
    return {i: list(rows.values()) for i, rows in out.items()}


def roadmap(rng: random.Random, track1: str, track2: str | None, last: int) -> dict[str, Any]:
    """1학년 1학기부터 last번째 학기까지. 전공기초·필수는 대부분 듣고, 선택은 골라 듣는다."""
    courses = courses_of(track1, track2)
    taken: set[str] = set()
    terms = []
    for i in range(last + 1):
        pool = [c for c in courses.get(i, []) if c["code"] not in taken]
        weights = {c["code"]: rng.random() + (1.0 if c["tag"] != "전공선택" else 0.0) for c in pool}
        # 편성표 앞쪽 과목을 조금 더 고르게 해서, 많이 들은 과목과 적게 들은 과목이 갈리게 한다
        for position, c in enumerate(pool):
            weights[c["code"]] += 0.5 * (1 - position / len(pool))
        items = sorted(pool, key=lambda c: -weights[c["code"]])[: rng.randint(3, 5)]
        taken |= {c["code"] for c in items}
        for lane, name, activity, chance in ACTIVITIES[track1.split("-")[0]].get(i, []):
            if rng.random() < chance:
                items = [
                    *items,
                    {"lane": lane, "name": name, "tag": lane, **({"activity": activity} if activity else {})},
                ]
        if items:
            terms.append({"year": i // 2 + 1, "term": i % 2 + 1, "items": items})
    return {"terms": terms}


def remove() -> int:
    with store.engine.begin() as conn:  # 로드맵과 저장은 학생 행을 따라 함께 지워진다
        return conn.execute(delete(db.student).where(db.student.c.id.like(f"{PREFIX}%"))).rowcount


def add() -> int:
    """아직 없는 가상 선배를 넣고 넣은 수를 돌려준다. 있던 선배와 그 로드맵에 달린 저장은 건드리지 않는다."""
    now = datetime.now(UTC)
    # 저장 수는 앞사람부터 줄어들고, 컴퓨터공학부의 마지막 셋은 0개다
    cse = [("au-eng-컴퓨터공학부", *person, max(0, 8 - n) if n < 11 else 0) for n, person in enumerate(PEOPLE)]
    people = [*cse, *OTHERS]
    ids = [f"{PREFIX}{n:02d}" for n in range(1, len(people) + 1)]
    new: list[tuple[str, int, int]] = []
    with store.engine.begin() as conn:
        existing = set(conn.execute(select(db.student.c.id).where(db.student.c.id.like(f"{PREFIX}%"))).scalars())
        for n, (sid, person) in enumerate(zip(ids, people, strict=True)):
            if sid in existing:
                continue
            admission, cohort, track1, track2, year, term, outcome, career, saves = person
            data = roadmap(random.Random(100 + n), track1, track2, term_index(year, term))
            # 추천은 이미 한 것 가운데 0~3개. 활동을 먼저 고른다
            done = seniors.pick_candidates(data, year, term)
            done.sort(key=lambda c: c["lane"] == "교과")
            word = {"word": WORDS[n % len(WORDS)], "picks": done[: n % 4]}
            conn.execute(
                insert(db.student).values(
                    id=sid,
                    cohort=cohort,
                    admission_unit_id=admission,
                    year=year,
                    program_type="conv1" if track2 else "intensive",
                    track1_id=track1,
                    track2_id=track2,
                    program_status="confirmed",
                    created_at=now - timedelta(days=30),
                )
            )
            shared_id = conn.execute(
                insert(db.shared_roadmap)
                .values(
                    student_id=sid,
                    public=True,
                    outcome=outcome,
                    career={**career, **word},
                    show={"grades": False, "chat": True},
                    data=data,
                    year=year,
                    term=term,
                    published_at=now - timedelta(days=28 - n % 14),
                    updated_at=now,
                )
                .returning(db.shared_roadmap.c.id)
            ).scalar_one()
            new.append((sid, shared_id, saves))
        # 가상 선배들끼리 저장한 것으로 랭킹을 만든다
        for n, (owner, shared_id, saves) in enumerate(new):
            rng = random.Random(n)
            savers = [sid for sid in ids if sid != owner]
            rng.shuffle(savers)
            for k, sid in enumerate(savers[:saves]):
                at = now - timedelta(minutes=5 * (k + 1))
                conn.execute(insert(db.roadmap_save).values(student_id=sid, shared_id=shared_id, created_at=at))
    return len(new)


def main() -> int:
    url = store.engine.url
    if url.host not in ("localhost", "127.0.0.1") or url.database != "coursefit":
        print("내 컴퓨터의 개발 DB가 아니라서 그만둡니다.")
        return 1
    if "--remove" in sys.argv[1:]:
        print(f"가상 선배 {remove()}명을 지웠습니다.")
        return 0
    print(f"가상 선배 {add()}명을 넣었습니다.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
