"""시드 학생 데이터(data/seed/students.json)를 만든다. 개발용 가상 학생이며 실제 학생 정보가 아니다.

사용법: uv run python scripts/build_seed.py
행 형식: (연도, 학기, 과목코드, 과목명, 학점, 성적, 이수구분, 귀속 트랙, 교양 묶음, 교양 분야)
"""

import hashlib
import json
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "data" / "seed" / "students.json"
# 개발용 시드 계정의 공통 비밀번호. 실제 종합정보시스템 계정과는 아무 관계가 없다.
SEED_PASSWORD = "coursefit-dev"
B, S, F = "basic", "selective", "free"
HUM, SOC, SCI, MIX = "인문학적 상상력", "사회과학적 상상력", "과학기술 상상력", "융합적 상상력"


def rows(items, state="done"):
    keys = [
        "taken_year",
        "taken_term",
        "code",
        "name",
        "credits",
        "grade",
        "category",
        "slot",
        "liberal_group",
        "liberal_area",
    ]
    return [dict(zip(keys, r, strict=True), state=state) for r in items]


# 21학번, 웹공학 × 빅데이터, 4학년. 19~23학번 교양 기준이 적용된다.
A = rows(
    [
        (2021, 1, "GEN0656", "글로벌 이슈와 시민의식", 2, "A0", "교필", None, S, SOC),
        (2021, 1, "REQ0018", "문제해결을 위한 코딩 첫 걸음", 2, "A+", "교필", None, B, None),
        (2021, 1, "REQ0020", "사고와 표현(읽기와 쓰기)", 2, "B+", "교필", None, B, None),
        (2021, 1, "REQ0312", "영어커뮤니케이션 독해/작문 Ⅱ", 2, "A0", "교필", None, B, None),
        (2021, 1, "GEN0789", "대학생활 길라잡이", 1, "P", "일교", None, F, None),
        (2021, 1, "GEN0858", "빅데이터와 인공지능 세상", 3, "A0", "선필교", None, S, SOC),
        (2021, 1, "CTE0001", "컴퓨터프로그래밍", 3, "A+", "전기", 2, None, None),
        (2021, 1, "CTE0002", "웹프로그래밍기초", 3, "A0", "전기", 1, None, None),
        (2021, 2, "CCA0005", "삶과 꿈", 2, "A0", "교필", None, S, HUM),
        (2021, 2, "REQ0023", "사고와 표현(발표와 토론)", 2, "A0", "교필", None, B, None),
        (2021, 2, "REQ0024", "디자인 Thinking", 2, "B+", "교필", None, S, MIX),
        (2021, 2, "REQ0422", "영어커뮤니케이션 청취/회화 Ⅱ", 2, "A+", "교필", None, B, None),
        (2021, 2, "U121028", "문화콘텐츠 스토리텔링 전략", 3, "B+", "일교", None, F, None),
        (2021, 2, "GEN0805", "아이디어 기술사업화", 3, "A0", "일선", None, None, None),
        (2021, 2, "GEN0821", "저작권(IP)과 콘텐츠경영", 3, "B+", "일선", None, None, None),
        (2021, 2, "GEN0883", "스타트업 플랫폼 비즈니스 모델", 3, "A0", "일선", None, None, None),
        (2024, 1, "GEN0906", "미래과학기술의 이해", 3, "P", "일교", None, F, None),
        (2024, 1, "GEN0724", "상상력이노베이터", 3, "A0", "선필교", None, S, MIX),
        (2024, 1, "V020001", "객체지향언어1", 3, "A0", "전선", 2, None, None),
        (2024, 1, "V020002", "자료구조", 3, "B+", "전선", 2, None, None),
        (2024, 1, "V020003", "컴퓨터구조", 3, "B0", "전선", 1, None, None),
        (2024, 1, "V020004", "프로그래밍랩", 3, "A0", "전선", 1, None, None),
        (2024, 1, "V020005", "프로그래밍언어론", 3, "B+", "전선", 2, None, None),
        (2024, 2, "U122076", "디지털 전환과 미래사회", 3, "A0", "일교", None, F, None),
        (2024, 2, "V022006", "빅데이터기초", 3, "B+", "전필", 2, None, None),
        (2024, 2, "V024003", "웹프로그래밍", 3, "B0", "전필", 1, None, None),
        (2024, 2, "V020007", "객체지향언어2", 3, "A0", "전선", 1, None, None),
        (2024, 2, "V020008", "데이터통신", 3, "B0", "전선", 1, None, None),
        (2024, 2, "V020010", "알고리즘", 3, "B+", "전선", 1, None, None),
        (2024, 2, "V020011", "오픈소스소프트웨어", 3, "A0", "전선", 1, None, None),
        (2025, 1, "V024004", "웹서버프로그래밍", 3, "A0", "전필", 1, None, None),
        (2025, 1, "V020012", "데이터베이스", 3, "B+", "전선", 2, None, None),
        (2025, 1, "V020013", "소프트웨어공학", 3, "B+", "전선", 2, None, None),
        (2025, 1, "V020014", "운영체제", 3, "B0", "전선", 1, None, None),
        (2025, 1, "GEN0787", "경력개발과 성공취업", 3, "A0", "일선", None, None, None),
        (2025, 2, "V022004", "데이터베이스설계", 3, "B+", "전필", 2, None, None),
        (2025, 2, "V024005", "웹프레임워크1", 3, "A0", "전필", 1, None, None),
        (2025, 2, "V020016", "시스템프로그래밍", 3, "B+", "전선", 1, None, None),
        (2025, 2, "V020017", "네트워크프로그래밍", 3, "B0", "전선", 2, None, None),
        (2025, 2, "V020018", "설계패턴", 3, "B+", "전선", 1, None, None),
        (2025, 2, "V020019", "컴퓨터비젼", 3, "A0", "전선", 2, None, None),
        (2026, 1, "V022003", "데이터마이닝", 3, "B+", "전필", 2, None, None),
        (2026, 1, "V022005", "빅데이터프로그래밍", 3, "B0", "전필", 2, None, None),
        (2026, 1, "V024006", "웹프레임워크2", 3, "A0", "전필", 1, None, None),
        (2026, 1, "V024008", "웹공학 캡스톤디자인", 3, "B+", "전필", 1, None, None),
    ]
)

# 24학번, 모바일소프트웨어 × 빅데이터, 3학년 2학기 재학 중.
LIB24 = [
    (2024, 1, None, "사고와 표현", 3, "A0", "교필", None, B, None),
    (2024, 1, None, "영어커뮤니케이션 독해·작문", 2, "B+", "교필", None, B, None),
    (2024, 1, None, "AI와 SW 기초", 3, "A+", "교필", None, B, None),
    (2024, 1, None, "한성 이마기난스", 3, "A0", "교필", None, B, None),
]
B_DONE = rows(
    LIB24
    + [
        (2024, 1, "CTE0001", "컴퓨터프로그래밍", 3, "A+", "전기", 1, None, None),
        (2024, 1, "GEN0858", "빅데이터와 인공지능 세상", 3, "A0", "선필교", None, S, SOC),
        (2024, 2, None, "영어커뮤니케이션 청취·회화", 2, "A0", "교필", None, B, None),
        (2024, 2, "V020004", "프로그래밍랩", 3, "A0", "전선", 1, None, None),
        (2024, 2, "M020046", "오픈소스 AI·SW 융합 프로젝트", 3, "A0", "전선", 2, None, None),
        (2024, 2, "GEN0724", "상상력이노베이터", 3, "A+", "선필교", None, S, MIX),
        (2024, 2, None, "인문학 영역 교양 (예시)", 3, "B+", "선필교", None, S, HUM),
        (2024, 2, "GEN0906", "미래과학기술의 이해", 3, "P", "일교", None, F, None),
        (2025, 1, "V020001", "객체지향언어1", 3, "A+", "전선", 1, None, None),
        (2025, 1, "V020002", "자료구조", 3, "B+", "전선", 2, None, None),
        (2025, 1, "V020003", "컴퓨터구조", 3, "B+", "전선", 1, None, None),
        (2025, 1, "V020006", "확률및통계", 3, "A0", "전선", 2, None, None),
        (2025, 1, "V020005", "프로그래밍언어론", 3, "B0", "전선", 2, None, None),
        (2025, 1, None, "과학기술 영역 교양 (예시)", 3, "A0", "선필교", None, S, SCI),
        (2025, 2, "V021003", "모바일&스마트시스템", 3, "A0", "전필", 1, None, None),
        (2025, 2, "V022006", "빅데이터기초", 3, "A0", "전필", 2, None, None),
        (2025, 2, "V020007", "객체지향언어2", 3, "B+", "전선", 1, None, None),
        (2025, 2, "V020010", "알고리즘", 3, "B0", "전선", 2, None, None),
        (2025, 2, "V020008", "데이터통신", 3, "B+", "전선", 1, None, None),
        (2025, 2, "GEN0787", "경력개발과 성공취업", 3, "A+", "일선", None, None, None),
        (2026, 1, "V021004", "안드로이드프로그래밍", 3, "A+", "전필", 1, None, None),
        (2026, 1, "V022003", "데이터마이닝", 3, "A0", "전필", 2, None, None),
        (2026, 1, "V020012", "데이터베이스", 3, "B+", "전선", 2, None, None),
        (2026, 1, "V020014", "운영체제", 3, "B0", "전선", 1, None, None),
        (2026, 1, "V020013", "소프트웨어공학", 3, "B+", "전선", 1, None, None),
    ]
)
B_NOW = rows(
    [
        (2026, 2, "V021006", "고급모바일프로그래밍", 3, None, "전필", 1, None, None),
        (2026, 2, "V022004", "데이터베이스설계", 3, None, "전필", 2, None, None),
        (2026, 2, "V020016", "시스템프로그래밍", 3, None, "전선", 1, None, None),
        (2026, 2, "V020017", "네트워크프로그래밍", 3, None, "전선", 2, None, None),
    ],
    state="in_progress",
)

# 26학번, 컴퓨터공학부 1학년 수료, 트랙 선택 직전.
D = rows(
    [
        (2026, 1, None, "사고와 표현", 3, "A0", "교필", None, B, None),
        (2026, 1, None, "영어커뮤니케이션 독해·작문", 2, "B+", "교필", None, B, None),
        (2026, 1, None, "AI와 SW 기초", 3, "A0", "교필", None, B, None),
        (2026, 1, None, "한성 이마기난스", 3, "A0", "교필", None, B, None),
        (2026, 1, "CTE0001", "컴퓨터프로그래밍", 3, "A+", "전기", None, None, None),
        (2026, 1, "GEN0858", "빅데이터와 인공지능 세상", 3, "A0", "선필교", None, S, SOC),
        (2026, 2, None, "영어커뮤니케이션 청취·회화", 2, "A0", "교필", None, B, None),
        (2026, 2, "CTE0002", "웹프로그래밍기초", 3, "A0", "전기", None, None, None),
        (2026, 2, "V020004", "프로그래밍랩", 3, "A0", "전선", None, None, None),
        (2026, 2, "GEN0724", "상상력이노베이터", 3, "B+", "선필교", None, S, MIX),
        (2026, 2, "GEN0906", "미래과학기술의 이해", 3, "P", "일교", None, F, None),
    ]
)


def student(no, name, au, year, term, cal, program, points, courses, activities=(), day_night="주간"):
    return {
        "id": no,
        "password_hash": hashlib.sha256(f"{no}:{SEED_PASSWORD}".encode()).hexdigest(),
        "name": name,
        "cohort": 2000 + int(no[:2]),
        "admission_unit_id": au,
        "day_night": day_night,
        "year": year,
        "term": term,
        "calendar_year": cal[0],
        "calendar_term": cal[1],
        "program": program,
        "points": points,
        "courses": courses,
        "activities": list(activities),
    }


def prog(kind="conv1", t1=None, t2=None, status="none"):
    return {"type": kind, "track1": t1, "track2": t2, "status": status}


CS = "au-eng-컴퓨터공학부"
STUDENTS = [
    student(
        "2171001",
        "한서윤",
        CS,
        4,
        2,
        (2027, 1),
        prog(t1="eng-4910", t2="eng-4896", status="confirmed"),
        640,
        A,
    ),
    student(
        "2471002",
        "김도윤",
        CS,
        3,
        2,
        (2026, 2),
        prog(t1="eng-4889", t2="eng-4896", status="confirmed"),
        520,
        B_DONE + B_NOW,
    ),
    student("2771003", "이하린", "au-sclscn-사회과학부", 1, 1, (2027, 1), prog(), 0, []),
    student(
        "2671004",
        "박지호",
        CS,
        2,
        1,
        (2027, 1),
        prog(),
        120,
        D,
        activities=[
            {"name": "교내 해커톤", "kind": "비교과", "note": "참여", "related_units": []},
            {"name": "코딩 튜터링", "kind": "비교과", "note": "수료", "related_units": []},
        ],
    ),
    student("2771005", "최유나", "au-crecon-2762", 1, 1, (2027, 1), prog(), 0, []),
    student("2771006", "정민서", "au-hmnart-5650", 1, 1, (2027, 1), prog(), 0, []),
    student("2771007", "오태경", "au-sclscn-사회과학부", 1, 1, (2027, 1), prog(), 0, [], day_night="야간"),
]

if __name__ == "__main__":
    OUT.write_text(
        json.dumps(
            {"meta": {"note": "개발용 시드 데이터. 실제 학생 정보가 아니다."}, "students": STUDENTS},
            ensure_ascii=False,
            indent=1,
        )
    )
    print(len(STUDENTS), "students")
