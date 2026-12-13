"""로컬 개발 DB에 데모 시나리오용 가상 데이터를 넣고 뺀다. 데모 로그인(app/demo.py)으로 둘러볼 때 빈 화면이 없게 한다.

    uv run python scripts/mock_seniors.py         # 먼저: 웹공학·빅데이터 등 가상 선배
    uv run python scripts/seed_demo.py            # 넣는다 (넣었던 것은 지우고 다시 넣는다)
    uv run python scripts/seed_demo.py --remove   # 모두 지운다 (데모로 들어와 만든 학생 포함)

넣는 것
- 3학년 데모(모바일소프트웨어 × 빅데이터)와 같은 조합의 가상 선배 로드맵. "이번 학기" 탭이 비지 않게 한다
- 모바일소프트웨어·빅데이터·웹공학 트랙의 커뮤니티 글, 댓글, 좋아요 (인기글 하나 포함)

내 컴퓨터의 DB가 아니면 돌지 않는다. 학번 자리는 "mock-d01"처럼 적어서 실제 학번과 겹치지 않고 로그인할 수도 없다.
"""

import random
import sys
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
sys.path.insert(0, str(Path(__file__).resolve().parent))

from mock_seniors import roadmap  # noqa: E402
from sqlalchemy import delete, insert  # noqa: E402

from app import community, db, demo  # noqa: E402
from app.rules.progress import term_index  # noqa: E402
from app.store import store  # noqa: E402

PREFIX = "mock-d"
MOBILE, BIG, WEB = "eng-4889", "eng-4896", "eng-4910"
# (입학 연도, 1트랙, 2트랙, 지금 학년, 학기, 진로, 진로 내용)
SENIORS: list[tuple[int, str, str, int, int, str, dict[str, Any]]] = [
    (2020, MOBILE, BIG, 4, 2, "취업", {"company": "가상하늘모바일", "role": "안드로이드 개발자"}),
    (2020, MOBILE, BIG, 4, 2, "취업", {"company": "가상데이터온", "role": "데이터 분석가"}),
    (2021, MOBILE, BIG, 4, 2, "취업", {"company": "가상스윗앱스", "role": "iOS 개발자"}),
    (2021, MOBILE, BIG, 4, 2, "진학", {"school": "가상대학교 대학원", "major": "데이터사이언스"}),
    (2022, MOBILE, BIG, 4, 1, "재학 중", {}),
    (2022, BIG, MOBILE, 4, 1, "재학 중", {}),
    (2023, MOBILE, BIG, 3, 2, "재학 중", {}),
]
# (트랙, 글쓴이 순번, 며칠 전, 제목, 본문, 익명, 댓글 [(글쓴이 순번, 본문)], 좋아요 수)
POSTS: list[tuple[str, int, int, str, str, bool, list[tuple[int, str]], int]] = [
    (MOBILE, 0, 2, "모바일프로그래밍 과제 팁 공유해요",
     "안드로이드 스튜디오 에뮬레이터가 느리면 실제 폰을 USB로 연결해서 돌려 보세요. "
     "빌드 시간이 절반으로 줄어요.\n과제는 화면 설계부터 먼저 그려 두면 훨씬 편해요.",
     False, [(1, "실기기 연결 꿀팁 감사합니다!"), (2, "화면 설계 툴은 뭐 쓰셨어요?"),
             (0, "피그마 무료 플랜으로 충분했어요")], 7),
    (MOBILE, 2, 1, "3학년 2학기 시간표 어떻게 짜셨나요?",
     "전공선택을 몇 개 넣을지 고민이에요. 캡스톤 준비도 같이 하려니까 학점이 부담되네요.",
     True, [(4, "저는 전공 4개에 교양 1개로 맞췄어요"), (5, "캡스톤 전에 데이터베이스는 꼭 들어 두세요")], 3),
    (MOBILE, 4, 5, "앱 개발 동아리 같이 하실 분",
     "방학 동안 작은 앱 하나 출시해 보려고 해요. 기획 1명, 개발 2명 정도 생각하고 있어요.",
     False, [(3, "관심 있어요! 쪽지 드릴게요")], 2),
    (BIG, 1, 3, "빅데이터 트랙 자격증 순서 추천",
     "SQLD → ADsP → 정보처리기사 순서로 땄는데 수업 내용이랑 겹쳐서 준비가 수월했어요.",
     False, [(6, "SQLD는 몇 학년 때 따셨어요?"), (1, "2학년 겨울방학에 땄어요")], 5),
    (BIG, 5, 0, "데이터분석 프로젝트 주제 고민",
     "공공데이터로 할지 크롤링으로 할지 고민 중이에요. 다들 어떤 주제로 하셨나요?",
     True, [(2, "공공데이터포털이 정리가 잘 돼 있어서 시작하기 좋아요")], 1),
    (WEB, 3, 4, "웹 프레임워크 수업 들을 만한가요?",
     "2트랙으로 웹공학을 고민 중인데, 프레임워크 수업 난이도가 궁금해요.",
     False, [(0, "과제가 많지만 포트폴리오로 쓰기 좋아요")], 2),
]  # fmt: skip


def _ids() -> list[str]:
    return [f"{PREFIX}{n:02d}" for n in range(1, len(SENIORS) + 1)]


def remove() -> tuple[int, int]:
    """넣었던 가상 선배와 데모로 들어와 만든 학생을 지운다. 글·댓글·로드맵은 학생 행을 따라 함께 지워진다."""
    with store.engine.begin() as conn:
        seniors = conn.execute(delete(db.student).where(db.student.c.id.like(f"{PREFIX}%"))).rowcount
        demos = conn.execute(delete(db.student).where(db.student.c.id.like(f"{demo.PREFIX}%"))).rowcount
    return seniors, demos


def add() -> tuple[int, int]:
    now = datetime.now(UTC)
    ids = _ids()
    with store.engine.begin() as conn:
        conn.execute(delete(db.student).where(db.student.c.id.like(f"{PREFIX}%")))
        for n, (sid, senior) in enumerate(zip(ids, SENIORS, strict=True)):
            cohort, track1, track2, year, term, outcome, career = senior
            conn.execute(
                insert(db.student).values(
                    id=sid,
                    cohort=cohort,
                    admission_unit_id="au-eng-컴퓨터공학부",
                    year=year,
                    program_type="conv1",
                    track1_id=track1,
                    track2_id=track2,
                    program_status="confirmed",
                    created_at=now - timedelta(days=30),
                )
            )
            conn.execute(
                insert(db.shared_roadmap).values(
                    student_id=sid,
                    public=True,
                    outcome=outcome,
                    career=career,
                    show={"grades": False},
                    data=roadmap(random.Random(500 + n), track1, track2, term_index(year, term)),
                    year=year,
                    term=term,
                    published_at=now - timedelta(days=20 - n),
                    updated_at=now,
                )
            )
    for sid in ids:
        community.ensure_nickname(sid)
    with store.engine.begin() as conn:
        for track, author, days, title, body, anonymous, comments, likes in POSTS:
            # 인기글은 그날 오전 10시 전에 받은 좋아요로 고른다. 글과 좋아요를 하루 이상 앞에 둔다
            at = now - timedelta(days=days, hours=3)
            post_id = conn.execute(
                insert(db.community_post)
                .values(
                    student_id=ids[author],
                    track_id=track,
                    title=title,
                    body=body,
                    created_at=at,
                    seen_at=at,
                    anonymous=anonymous,
                )
                .returning(db.community_post.c.id)
            ).scalar_one()
            for k, (writer, text) in enumerate(comments):
                conn.execute(
                    insert(db.community_comment).values(
                        post_id=post_id,
                        student_id=ids[writer],
                        body=text,
                        anonymous=anonymous and writer == author,
                        created_at=at + timedelta(minutes=20 * (k + 1)),
                    )
                )
            for sid in [s for s in ids if s != ids[author]][:likes]:
                conn.execute(
                    insert(db.community_post_like).values(
                        student_id=sid, post_id=post_id, created_at=at + timedelta(minutes=30)
                    )
                )
    return len(ids), len(POSTS)


def main() -> int:
    url = store.engine.url
    if url.host not in ("localhost", "127.0.0.1") or url.database != "coursefit":
        print("내 컴퓨터의 개발 DB가 아니라서 그만둡니다.")
        return 1
    if "--remove" in sys.argv[1:]:
        seniors, demos = remove()
        print(f"가상 선배 {seniors}명과 데모 학생 {demos}명을 지웠습니다.")
        return 0
    seniors, posts = add()
    print(f"가상 선배 {seniors}명, 커뮤니티 글 {posts}개를 넣었습니다.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
