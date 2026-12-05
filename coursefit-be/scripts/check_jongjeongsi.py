"""종정시에서 내 성적조회(누적) 화면이 읽히는지 직접 확인한다.

    uv run python scripts/check_jongjeongsi.py

학번과 비밀번호를 물어보고(비밀번호는 화면에 보이지 않는다) 종정시에 한 번 다녀온다.
읽은 결과는 개수와 합계만 보여 준다. 이름, 과목명, 성적은 출력하지 않고 아무것도 저장하지 않는다.
종정시는 같은 계정의 중복 로그인을 막으므로, 브라우저에 열어 둔 종정시는 로그아웃된다.
"""

import getpass
import sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app import jongjeongsi as portal  # noqa: E402


def main() -> int:
    student_no = input("학번: ").strip()
    password = getpass.getpass("종정시 비밀번호: ")
    trace: list[str] = []
    try:
        grades = portal.fetch_grades(student_no, password, trace=trace)
    except portal.PortalError as error:
        print("\n".join(trace))
        print(f"실패: {type(error).__name__}: {error}")
        return 1
    print("\n".join(trace))
    earned = [r for r in grades.rows if r.grade not in portal.NOT_EARNED]
    print(f"소속 {grades.unit} · 학기 {len({(r.year, r.term) for r in grades.rows})}개 · 과목 {len(grades.rows)}개")
    print(f"받은 학점 {sum(r.credits for r in earned):g}")
    print("이수구분별 학점:", {category: f"{credits:g}" for category, credits in _credits(earned).items()})
    print("필수교양(기초) 과목 이름:", len(grades.basic_names), "개")
    print("선택필수교양 영역별 학점:", {area: f"{credits:g}" for area, credits in grades.area_credits.items()})
    return 0


def _credits(rows: list[portal.GradeRow]) -> Counter[str]:
    out: Counter[str] = Counter()
    for row in rows:
        out[row.category] += row.credits  # type: ignore[assignment]
    return out


if __name__ == "__main__":
    raise SystemExit(main())
