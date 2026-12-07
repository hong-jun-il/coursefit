# /// script
# requires-python = ">=3.12"
# dependencies = ["httpx>=0.27", "beautifulsoup4>=4.12"]
# ///
"""스마트자기관리시스템(hsportal.hansung.ac.kr)의 비교과 프로그램 메타데이터 수집 (초안).

사용법 (파싱을 손으로 확인할 때만. 운영에서는 백엔드의 예약 수집이 DB에 넣는다):
    uv run scripts/crawl_programs.py --approved --out /tmp/programs.json

결과 파일은 저장소에 넣지 않는다. 학교 사이트의 내용이라 공개 저장소에 다시 올리지 않는다.

먼저 읽을 것
- 이 사이트의 robots.txt는 첫 화면 외 자동 수집을 막고 있다(Disallow: /). 공모전 출품작으로 수집 허락을
  받았다(2026-12-03 팀 확인). 실수로 돌리는 일을 막으려고 --approved 를 붙여야만 실행된다.
- 로그인 없이 열리는 목록 화면과 상세 화면만 읽는다. 학번·비밀번호는 쓰지 않는다.
- 상세 화면은 프로그램마다 한 번만 읽는다. 지난번에 읽은 프로그램은 목록의 값이 그대로면 다시 읽지 않는다.
- 본문, 첨부파일, 담당자 연락처, 조회수, 현재 신청 인원은 담지 않는다. 이미지는 주소만 담는다.

2026-11-28 시험 실행(목록마다 첫 쪽만)에서 확인한 것
- 카드 파싱: 제목, 운영 기관, 포인트, 개인·팀, 정원, 신청·운영 기간이 빠짐없이 읽혔다 (23건).
- 영역 분류: 영역별 목록이 서로 다른 프로그램을 돌려주어 분류가 제대로 붙었다.
- 운영 기관과 부서는 한 칸(.institution)에 함께 들어 있다. 예: "행정부서 글로컬협력처".

아직 확인하지 못한 것
- 쪽 넘김: 첫 쪽만 돌려 봐서 2쪽 이후로 넘어가는지는 보지 못했다. 주소를 만들지 않고 화면 안의
  쪽 번호 링크를 따라가도록 했다(find_page_links).
- 핵심역량 분류: /ko/program/all/list/HS1/HS1-1/1 같은 주소 여섯 개가 모두 전체 목록과 같은 12건을
  돌려주었다. 주소로는 걸러지지 않는다는 뜻이라, 틀린 분류를 넣지 않으려고 수집에서 뺐다.
- "기타" 영역은 0건이었다. 프로그램이 없는 것인지 주소가 다른 것인지 모른다.

2026-12-03 상세 화면 한 건(14046)에서 확인한 것
- 모집대상, 학년/성별, 학과, 운영 부서, 분류(대분류 > 소분류), 해시태그, 장소, 목적 요약,
  대표 이미지(500x296), 본문 속 포스터 이미지가 로그인 없이 읽힌다.
- 한 건만 봤다. 회차가 여러 개인 프로그램과 칸이 비어 있는 프로그램의 모양은 보지 못했다.
  그래서 회차 정보는 담지 않고, 없는 칸은 비워 둔다.
"""

import argparse
import os
import sys
from datetime import UTC, datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.programs_crawl import Fetcher, crawl, crawl_details, keep_recent, load_previous, reuse_detail, save  # noqa: E402


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--out", type=Path, required=True, help="결과를 쓸 파일 (저장소 밖에 둔다)")
    parser.add_argument("--max-pages", type=int, default=40, help="목록 하나에서 읽을 최대 쪽 수")
    parser.add_argument("--delay", type=float, default=1.5, help="요청 사이 간격(초)")
    parser.add_argument("--since-days", type=int, default=200, help="운영 종료 후 이 일수가 지나면 뺀다")
    parser.add_argument("--approved", action="store_true", help="운영 부서의 허락을 받았음을 확인한다")
    parser.add_argument("--no-details", action="store_true", help="상세 화면은 읽지 않는다")
    parser.add_argument("--refresh-details", action="store_true", help="지난번에 읽은 상세 화면도 다시 읽는다")
    args = parser.parse_args()

    if not args.approved:
        print("이 사이트는 robots.txt로 자동 수집을 막고 있어요. 허락받은 범위 안에서 돌린다면 --approved 를 붙이세요.")
        return 2
    contact = os.environ.get("CRAWL_CONTACT", "contact: see repository")
    now = datetime.now(UTC)
    fetcher = Fetcher(args.delay, contact)
    programs = keep_recent(crawl(fetcher, args.max_pages), args.since_days, now)
    previous = load_previous(args.out)
    if args.no_details:
        for program in programs:  # 지난번에 읽어 둔 것이 있으면 잃지 않는다
            reuse_detail(program, previous)
    else:
        read = crawl_details(fetcher, programs, {} if args.refresh_details else previous, now)
        print(f"상세 화면 {read}건을 새로 읽음 (나머지 {len(programs) - read}건은 지난번 값)")
    result = save(programs, args.out, now)
    print(f"{len(programs)}건 → {args.out} ({result})")
    if result == "refused":
        print(
            "수집 건수가 지난번의 절반 아래예요. 화면 구조가 바뀌었을 수 있어 파일을 덮어쓰지 않았어요.",
            file=sys.stderr,
        )
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
