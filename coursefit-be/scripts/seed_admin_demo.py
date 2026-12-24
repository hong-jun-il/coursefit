"""로컬 개발 DB에 관리자 화면을 볼 가상 데이터를 넣고 뺀다: 관리자 계정, 학생, 로드맵, 시간표, 활동, 신고.

    uv run python scripts/seed_admin_demo.py            # 넣는다 (넣었던 것은 지우고 다시 넣는다)
    uv run python scripts/seed_admin_demo.py --remove   # 지운다

내 컴퓨터의 개발 DB가 아니면 돌지 않는다. 학생은 모두 가상이고, 학번 자리가 "mock-a001"처럼 시작해 로그인할 수 없다.
관리자 계정의 비밀번호는 돌릴 때마다 새로 만들어 마지막 줄에 보여준다.
강의가 DB에 있으면(scripts/import_lectures.py) 2026-1의 분반을 가상의 2027-1로 옮겨 수강 수요도 볼 수 있게 한다.
"""

import io
import random
import secrets
import sys
import uuid
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from PIL import Image, ImageDraw  # noqa: E402
from sqlalchemy import delete, insert, select, update  # noqa: E402

from app import admin, community, db, images, moderation  # noqa: E402
from app.catalog import CATEGORY_KO, get_catalog, ipp_only  # noqa: E402
from app.models import PastActivity, Program, Student, TakenCourse  # noqa: E402
from app.photos import photos  # noqa: E402
from app.rules import draft  # noqa: E402
from app.store import KST, store  # noqa: E402

PREFIX = "mock-a"
NEXT = "2027-1"  # 수강 수요를 볼 다음 학기
ACCOUNTS = [
    ("haksa@example.com", "all", None),
    ("it@example.com", "college", "IT공과대학"),
    ("social@example.com", "college", "미래융합사회과학대학"),
    ("ops@example.com", "community", None),
]
WAITING = ("design@example.com", "college", "디자인대학")  # 초대만 하고 비밀번호를 정하지 않은 계정
MOBILE, BIG, DIGITAL, WEB = "eng-4889", "eng-4896", "eng-4903", "eng-4910"
# (소속, 1트랙, 2트랙, 몇 명)
COMBOS: list[tuple[str, str, str | None, int]] = [
    ("au-eng-컴퓨터공학부", MOBILE, BIG, 24),
    ("au-eng-컴퓨터공학부", WEB, BIG, 19),
    ("au-eng-컴퓨터공학부", MOBILE, WEB, 14),
    ("au-eng-컴퓨터공학부", DIGITAL, MOBILE, 9),
    ("au-eng-컴퓨터공학부", BIG, "sclscn-5338", 6),
    ("au-eng-기계전자공학부", "eng-4917", "eng-4924", 8),
    ("au-eng-산업시스템공학부", "eng-4994", "eng-5022", 7),
    ("au-sclscn-사회과학부", "sclscn-5330", "sclscn-5346", 12),
    ("au-sclscn-사회과학부", "sclscn-5276", "sclscn-5283", 7),
    ("au-design-ICT디자인학부", "design-5175", "design-5147", 9),
    ("au-design-글로벌패션산업학부", "design-5105", "design-5112", 6),
    ("au-hmnart-크리에이티브인문학부", "hmnart-5615", "hmnart-5622", 6),
    ("au-crecon-2779", "crecon-2779", None, 8),
    ("au-eng-컴퓨터공학부", DIGITAL, "design-5133", 2),  # 5명이 안 되는 조합은 화면에 이름이 보이지 않는다
]
# (학기 순번, 갈래, 이름, 교외 활동의 종류, 비율)
ACTIVITIES: list[tuple[int, str, str, str | None, float]] = [
    (0, "비교과", "2025학년도 1학기 전공설계지도(AA) 상담", None, 0.7),
    (0, "교외", "가상 동아리", "동아리", 0.4),
    (1, "비교과", "2025-2 English Corner", None, 0.35),
    (1, "자격증", "컴퓨터활용능력", None, 0.4),
    (2, "교외", "가상 동아리", "동아리", 0.45),
    (2, "자격증", "SQL 개발자(SQLD)", None, 0.3),
    (3, "비교과", "[재맞고] 2025-2 커리어로드맵 경진대회", None, 0.4),
    (3, "자격증", "SQL 개발자(SQLD)", None, 0.45),
    (3, "교외", "가상 아이디어 공모전", "공모전", 0.35),
    (4, "자격증", "데이터분석 준전문가(ADsP)", None, 0.4),
    (4, "교외", "가상 앱 공모전", "공모전", 0.5),
    (5, "교외", "가상 회사 하계 인턴", "인턴십", 0.35),
    (5, "비교과", "2025-동계 Life Design School", None, 0.4),
    (6, "자격증", "정보처리기사", None, 0.7),
    (6, "교외", "가상 회사 인턴", "인턴십", 0.5),
]
# 앞으로 계획한 활동: (갈래, 이름, 교외 활동의 종류, 비율). 남은 학기에 앞에서부터 하나씩 넣는다
PLANS: list[tuple[str, str, str | None, float]] = [
    ("자격증", "정보처리기사", None, 0.7),
    ("교외", "가상 회사 인턴", "인턴십", 0.6),
    ("비교과", "2026학년도 1학기 전공설계지도(AA) 상담", None, 0.6),
    ("자격증", "데이터분석 준전문가(ADsP)", None, 0.45),
    ("교외", "가상 앱 공모전", "공모전", 0.4),
]
# (트랙, 글쓴이, 몇 시간 전, 제목, 내용, 익명인지, 사진 수, 댓글들)
Post = tuple[str, int, int, str, str, bool, int, list[tuple[int, str]]]
POSTS: list[Post] = [
    (MOBILE, 0, 20, "모바일프로그래밍 과제 팁 공유해요", "에뮬레이터가 느리면 실제 폰을 연결해 보세요.", False, 0,
     [(1, "실기기 연결 꿀팁 감사합니다!"), (2, "그 조장 번호 이거예요. 010-0000-0000")]),
    (BIG, 3, 4, "전공 시험 족보 팝니다. 과목별로 다 있어요",
     "작년 중간, 기말 다 모아 놨어요. 과목당 5천 원이고 세 과목 이상이면 깎아 드려요.\n"
     "필요한 분은 댓글에 연락처 남겨 주세요.", True, 0, []),
    (MOBILE, 4, 26, "팀플 무임승차한 사람 공개합니다",
     "4주 동안 연락이 한 번도 안 됐어요. 대화 내용이랑 역할 분담표 올려요.", False, 3,
     [(5, "이런 것도 모르면서 전공은 왜 하는 거예요")]),
    (WEB, 7, 50, "취업 컨설팅 해 드려요", "합격 자소서 첨삭까지 다 해 드려요. 채팅 주세요.", False, 0, []),
]  # fmt: skip
# (몇 번째 글, 몇 번째 댓글(없으면 글), 신고한 학생들, 이유, 직접 적은 까닭)
REPORTS: list[tuple[int, int | None, list[int], str, str]] = [
    (3, None, [12], "광고 · 홍보", ""),
    (2, None, [9], "욕설 · 비하", ""),
    (2, 0, [10, 14], "욕설 · 비하", ""),
    (0, 1, [8, 12, 13], "개인정보 노출", ""),
    (1, None, [11], "기타", "저작권 문제도 있어 보여요"),
    (1, None, [8, 9, 10], "광고 · 홍보", ""),
]
# 이미 처리한 신고: (글쓴이, 며칠 전, 제목, 이유, 지웠는지, 다시 되돌렸는지, 처리한 사람)
DONE: list[tuple[int, int, str, str, bool, bool, str]] = [
    (15, 13, "스터디 같이 할 분", "광고 · 홍보", False, False, "커뮤니티 운영"),
    (3, 11, "토익 대리 응시 구해요", "기타", True, False, "커뮤니티 운영"),
    (16, 9, "동아리 신입 부원 모집해요", "광고 · 홍보", True, True, "커뮤니티 운영"),
    (17, 8, "교수님 개인 연락처 아는 분", "개인정보 노출", True, False, "학사운영팀"),
    (18, 6, "수업 녹음 파일 공유해요", "기타", True, False, "학사운영팀"),
    (19, 5, "중고 노트북 싸게 팔아요", "광고 · 홍보", True, False, "커뮤니티 운영"),
]


def _taken(rng: random.Random, units: list[str], index: int, start: int) -> list[TakenCourse]:
    """index번째 학기까지 들은 전공 과목. 전공기초·필수는 대부분 듣고 선택은 골라 듣는다."""
    out: dict[str, TakenCourse] = {}
    for slot, unit in enumerate(units, 1):
        for r in get_catalog().unit_courses(unit):
            at = (r["year"] - 1) * 2 + r["semester"] - 1
            key = r["code"] or r["name"]
            if at > index or key in out or ipp_only(r) or rng.random() > (0.95 if r["category"] != "elective" else 0.4):
                continue
            out[key] = TakenCourse(
                code=r["code"],
                name=r["name"],
                credits=r["credits"] or 3,
                category=CATEGORY_KO[r["category"]],  # type: ignore[arg-type]
                slot=slot,
                taken_year=start + at // 2,
                taken_term=at % 2 + 1,
                state="in_progress" if at == index else "done",
            )
    return list(out.values())


def _students(rng: random.Random) -> list[Student]:
    out = []
    for home, track1, track2, count in COMBOS:
        for _ in range(count):
            year = rng.choices([2, 3, 4], [3, 4, 3])[0]
            start = 2027 - year
            units = [u for u in (track1, track2) if u]
            rng.shuffle(units)
            program = Program(
                type="conv1" if len(units) > 1 else "intensive",
                track1=units[0],
                track2=units[1] if len(units) > 1 else None,
                status="confirmed",
            )
            out.append(
                Student(
                    id=f"{PREFIX}{len(out) + 1:03d}",
                    name="가상 학생",
                    cohort=start - rng.choice([0, 0, 0, 1]),  # 휴학한 학생은 한 해 먼저 들어왔다
                    admission_unit_id=home,
                    year=year,
                    term=2,
                    calendar_year=2026,
                    calendar_term=2,
                    program=program,
                    courses=_taken(rng, units, (year - 1) * 2 + 1, start),
                )
            )
    return out


def remove() -> int:
    """넣었던 가상 학생과 관리자 계정, 가상 강의를 지운다. 로드맵, 시간표, 글, 신고는 학생 행을 따라 함께 지워진다."""
    emails = [a[0] for a in (*ACCOUNTS, WAITING)]
    with store.engine.begin() as conn:
        conn.execute(delete(db.admin_account).where(db.admin_account.c.email.in_(emails)))
        conn.execute(delete(db.community_review).where(db.community_review.c.author_id.like(f"{PREFIX}%")))
        gone = conn.execute(delete(db.student).where(db.student.c.id.like(f"{PREFIX}%"))).rowcount
        conn.execute(delete(db.lecture).where(db.lecture.c.raw["mock"].as_boolean()))
        return gone


def add_accounts(password: str) -> None:
    for email, role, college in ACCOUNTS:
        _, token = admin.invite(email, role, college)  # type: ignore[arg-type]
        admin.set_password(token, password)
    admin.invite(*WAITING)  # type: ignore[arg-type]


def add_lectures() -> None:
    """올해 1학기의 분반을 다음 해 1학기로 옮겨 놓는다. 진짜 강의시간표가 나와 있으면 아무것도 하지 않는다."""
    old, new, unit = db.lecture, NEXT, db.lecture_unit
    if store.has_lectures(new) or not store.has_lectures("2026-1"):
        return
    with store.engine.begin() as conn:
        rows = [dict(r) for r in conn.execute(select(old).where(old.c.term == "2026-1")).mappings()]
        units: dict[int, list[dict[str, Any]]] = {}
        for r in conn.execute(select(unit).where(unit.c.lecture_id.in_([r["id"] for r in rows]))).mappings():
            units.setdefault(r["lecture_id"], []).append(dict(r))
        for row in rows:
            before = row.pop("id")
            values = {**row, "term": new, "raw": {"mock": True}}
            now_id = conn.execute(insert(old).values(**values).returning(old.c.id)).scalar_one()
            if before in units:
                conn.execute(insert(unit), [{**u, "lecture_id": now_id} for u in units[before]])


def _with_plans(rng: random.Random, plan: dict[str, Any]) -> dict[str, Any]:
    """로드맵의 남은 학기에 계획한 활동을 넣는다."""
    for term, (lane, name, activity, rate) in zip(plan["terms"], PLANS, strict=False):
        if rng.random() < rate:
            term["items"].append({"lane": lane, "name": name, "activity": activity})
    return plan


def _picks(rng: random.Random, lectures: list[dict[str, Any]], codes: set[str]) -> list[int]:
    """과목마다 분반 하나씩. 앞의 분반에 몰리게 고른다."""
    out = []
    for code in sorted(codes):
        sections = [r["id"] for r in lectures if r["code"] == code]
        if sections:
            out.append(rng.choice(sections[: rng.choice([1, 2, len(sections)])]))
    return out


def add_students(rng: random.Random) -> list[Student]:
    catalog = get_catalog()
    now, coming = store.lectures("2026-2"), store.lectures(NEXT)
    students = _students(rng)
    for s in students:
        store.upsert_student(s)
        plan = _with_plans(rng, draft.plan(s, catalog))
        with store.engine.begin() as conn:
            conn.execute(insert(db.roadmap).values(student_id=s.id, kind="main", data={"plan": plan}))
        index = (s.year - 1) * 2 + 1
        past = [
            PastActivity(year=at // 2 + 1, term=at % 2 + 1, lane=lane, name=name, activity=activity)
            for at, lane, name, activity, rate in ACTIVITIES
            if at <= index and rng.random() < rate
        ]
        store.change_past_activities(s.id, lambda _, mine=past: mine)
        # 이번 학기는 듣는 과목을, 다음 학기는 로드맵에 넣은 과목의 대부분을 시간표에 담는다
        first = plan["terms"][0]["items"] if plan["terms"] else []
        planned = {i["code"] for i in first if i.get("code") and rng.random() < 0.85}
        picks = {"2026-2": _picks(rng, now, {c.code for c in s.courses if c.state == "in_progress" and c.code})}
        picks[NEXT] = _picks(rng, coming, planned)
        for term, ids in picks.items():
            if ids:
                store.set_timetable(s.id, term, ids)
    return students


def _photo(student_id: str, kind: int) -> str:
    """대화 화면이나 표처럼 보이는 가상 사진."""
    image = Image.new("RGB", (700, 620), "#a9bed6" if kind < 2 else "#dfe3e8")
    draw = ImageDraw.Draw(image)
    if kind < 2:
        for i, (left, right, color) in enumerate(
            [(70, 400, "white"), (260, 630, "#ffdf8a"), (70, 490, "white"), (350, 630, "#ffdf8a")]
        ):
            x0, x1 = (left, right) if kind == 0 else (700 - right, 700 - left)
            draw.rounded_rectangle((x0, 90 + i * 120, x1, 175 + i * 120), radius=42, fill=color)
    else:
        draw.rounded_rectangle((90, 90, 610, 530), radius=16, fill="white")
        for i, width in enumerate((300, 400, 240, 360)):
            draw.rounded_rectangle((140, 150 + i * 85, 140 + width, 180 + i * 85), radius=15, fill="#c3cad3")
    raw = io.BytesIO()
    image.save(raw, "PNG")
    small, photo_id = images.to_webp(raw.getvalue()), uuid.uuid4().hex
    photos.put(photo_id, small.data)
    community.add_photo(photo_id, student_id, small.width, small.height)
    return photo_id


def _backdate(table: Any, row_id: int, at: datetime) -> None:
    with store.engine.begin() as conn:
        conn.execute(update(table).where(table.c.id == row_id).values(created_at=at))


def add_reports(students: list[Student]) -> None:
    now, ids = datetime.now(UTC), [s.id for s in students]
    for sid in ids[:20]:
        community.ensure_nickname(sid)
    # 먼저 처리한 것부터: 글을 쓰고, 신고하고, 관리자가 처리한다
    for author, days, title, reason, remove_it, restored, who in DONE:
        post_id = community.add_post(ids[author], WEB, title, "가상 글입니다.", [])
        community.report(ids[1], "post", post_id, ids[author], reason, None, title)
        moderation.resolve("post", post_id, remove_it, reason, who)
        if restored:
            moderation.restore("post", post_id, who)
        at = now - timedelta(days=days, minutes=days * 17)
        _backdate(db.community_post, post_id, at - timedelta(hours=5))
        with store.engine.begin() as conn:
            report, review = db.community_report, db.community_review
            mine = (report.c.kind == "post") & (report.c.target_id == post_id)
            conn.execute(update(report).where(mine).values(created_at=at - timedelta(hours=2)))
            handled = (review.c.kind == "post") & (review.c.target_id == post_id)
            conn.execute(update(review).where(handled).values(created_at=at))
    posts: list[tuple[int, list[int]]] = []
    for track, author, hours, title, body, anonymous, shots, comments in POSTS:
        shown = [_photo(ids[author], n) for n in range(shots)]
        post_id = community.add_post(ids[author], track, title, body, shown, anonymous)
        replies = [community.add_comment(ids[who], post_id, None, text) for who, text in comments]
        posts.append((post_id, replies))
        at = now - timedelta(hours=hours)
        _backdate(db.community_post, post_id, at)
        for n, reply in enumerate(replies, 1):
            _backdate(db.community_comment, reply, at + timedelta(minutes=30 * n))
    for order, (post, comment, who, reason, detail) in enumerate(REPORTS):
        post_id, replies = posts[post]
        kind, target = ("post", post_id) if comment is None else ("comment", replies[comment])
        table = db.community_post if comment is None else db.community_comment
        with store.engine.connect() as conn:
            row: Any = conn.execute(select(table).where(table.c.id == target)).mappings().one()
        snapshot = f"{row['title']}\n\n{row['body']}" if comment is None else row["body"]
        for sid in who:
            community.report(ids[sid], kind, target, row["student_id"], reason, detail or None, snapshot)
        report = db.community_report
        with store.engine.begin() as conn:
            mine = (report.c.kind == kind) & (report.c.target_id == target)
            conn.execute(update(report).where(mine).values(created_at=now - timedelta(hours=len(REPORTS) - order)))


def main() -> int:
    url = store.engine.url
    if url.host not in ("localhost", "127.0.0.1") or not (url.database or "").startswith("coursefit"):
        print("내 컴퓨터의 개발 DB가 아니라서 그만둡니다.")
        return 1
    store.init()
    removed = remove()
    if "--remove" in sys.argv[1:]:
        print(f"가상 학생 {removed}명과 관리자 계정을 지웠습니다.")
        return 0
    password = secrets.token_urlsafe(9)
    add_accounts(password)
    add_lectures()
    students = add_students(random.Random(20261221))
    add_reports(students)
    today = datetime.now(KST)
    print(f"{url.database}에 가상 학생 {len(students)}명, 신고, 관리자 계정을 넣었습니다. ({today:%Y.%m.%d %H:%M})")
    print("관리자 계정: " + ", ".join(a[0] for a in ACCOUNTS) + f" (비밀번호: {password})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
