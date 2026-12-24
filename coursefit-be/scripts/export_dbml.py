"""테이블 정의(app/db.py)를 DBML로 내보낸다. dbdiagram.io 등에 붙여 넣으면 그림으로 볼 수 있다.

실행: uv run python scripts/export_dbml.py   (결과: 저장소의 docs/schema.dbml)
테이블을 바꾸면 다시 돌린다. 설명은 아래 NOTES에 적는다.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from sqlalchemy import JSON, Boolean, DateTime, Float, Integer, String, Text  # noqa: E402

from app import db  # noqa: E402

OUT = Path(__file__).resolve().parents[2] / "docs" / "schema.dbml"

TABLE_NOTES = {
    "student": "학생 자리. 학생이 만든 것을 학번에 매어 둔다. 이름, 이수 과목, 성적은 DB에 넣지 않는다",
    "onboarding": "온보딩 상태. 학생당 1행",
    "roadmap": "학생의 로드맵. 탐색 로드맵 여러 개 또는 확정 로드맵 세 개까지. 지난 활동 기록도 여기에 한 행으로 둔다",
    "saved_program": "학생이 담아 둔 비교과 프로그램",
    "community_post": "커뮤니티 글. 밖으로는 학번 대신 닉네임과 입학 연도만 보낸다. 익명 글은 닉네임도 숨긴다",
    "community_profile": "커뮤니티 닉네임. 30일에 한 번 바꾼다. 대소문자만 다른 이름은 같은 것으로 본다",
    "community_photo": "글에 붙인 사진. 파일은 Object Storage에 있다. post_id가 비어 있으면 하루 뒤 지운다",
    "community_comment": "댓글과 답글(parent_id). 답글이 달린 댓글을 지우면 자리만 남긴다",
    "community_post_like": "글 좋아요",
    "community_post_bookmark": "글 북마크. 본인만 본다. 최근에 북마크한 순서로 보여준다",
    "community_comment_like": "댓글 좋아요",
    "community_report": "신고. 신고한 때의 내용을 함께 남긴다",
    "chat_room": "1:1 채팅방. 로드맵을 공개한 학생(senior)과 그것을 보고 말을 건 학생(junior)",
    "chat_message": "채팅 메시지. 둘 다 나간 방의 메시지는 지운다",
    "chat_report": "채팅 신고. 신고한 때의 최근 대화를 함께 남긴다",
    "job_run": "정해진 시각에 도는 작업의 실행 기록. 한 회차가 한 번만 돌게 한다",
    "lecture": "개설 강의. 한 학기의 분반 하나가 한 행이다. 학교 목록에서 빠지면 지우지 않고 closed_at을 적는다",
    "lecture_unit": "그 분반이 열린 트랙. 트랙에 따라 이수구분, 학년, 학점이 다르다",
    "timetable": "학생의 학기별 시간표",
    "timetable_lecture": "시간표에 담은 분반",
    "program": "비교과 프로그램. 백엔드의 예약 수집이 스마트자기관리시스템에서 읽어 넣는다",
    "shared_roadmap": "학생이 공개한 선배 로드맵. 학생당 1행. 공개를 끄면 data를 비운다. "
    "이수 과목을 담는 유일한 표이고, 이름과 학번은 담지 않는다",
    "roadmap_save": "선배 로드맵 저장함. 선배가 공개를 끄면 지운다",
    "admin_account": "관리자 계정. 학생과 이어지지 않는다. 이름은 역할과 단과대에서 나온다",
    "admin_session": "로그인한 관리자의 브라우저. 쓰는 동안 12시간씩 늘어난다",
    "admin_attempt": "잇달아 틀린 관리자 로그인. 다섯 번 틀리면 10분 동안 막는다. 없는 이메일도 똑같이 센다",
    "community_review": "신고를 처리한 기록. 한 글을 여러 번 처리하면 여러 행이다",
    "standard": "관리자가 고친 기준. 여기에 없는 것은 data/catalog의 파일 값을 쓴다",
    "standard_log": "기준을 적용한 이력. 그때의 값이 있어 되돌릴 수 있다",
}
NOTES = {
    "admin_account.role": "all(전체 관리자) | college(단과대 관리자) | community(커뮤니티 운영)",
    "admin_account.college": "단과대 관리자가 맡은 단과대",
    "admin_account.password_hash": "scrypt. 초대만 하고 비밀번호를 정하지 않았으면 비어 있다",
    "admin_account.link_hash": "비밀번호를 정하는 링크의 SHA-256. 한 번 쓰면 비운다",
    "admin_account.link_until": "링크를 쓸 수 있는 때",
    "admin_account.invited_at": "마지막으로 링크를 만든 때",
    "admin_account.seen_at": "마지막으로 접속한 때 (10분마다 적는다)",
    "admin_session.token_hash": "쿠키 값의 SHA-256",
    "community_review.kind": "post | comment",
    "community_review.author_id": "글쓴이. 탈퇴하면 비운다",
    "community_review.anonymous": "익명으로 쓴 것인지. 닉네임이 보이는 글과 따로 센다",
    "community_review.result": "removed(삭제) | kept(이상 없음) | restored(복구)",
    "community_review.reason": "신고 이유",
    "community_review.title": "처리한 때의 글 제목이나 댓글 내용. 글쓴이가 탈퇴하거나 30일이 지나 정말로 지우면 비운다",
    "community_review.admin_name": "처리한 관리자의 이름 (학사운영팀, 커뮤니티 운영)",
    "standard.kind": "graduation(학번별 졸업요건) | certification(트랙 졸업 인증) | curriculum(추천 과목)",
    "standard.key": "graduation은 시작 학번, certification은 트랙, curriculum은 트랙:학번",
    "standard.active": "학생에게 적용 중인 값. 비어 있으면 파일의 값을 쓴다",
    "standard.draft": "임시 저장한 값. 학생에게는 쓰이지 않는다",
    "standard.version": "저장할 때마다 1씩 는다. 두 관리자가 서로의 것을 덮어쓰지 않게 하는 데 쓴다",
    "standard_log.changes": "[{name, note}] 무엇이 어떻게 바뀌었는지",
    "standard_log.data": "적용한 값",
    "standard_log.admin_name": "적용한 관리자의 이름",
    "chat_room.senior_read": "선배가 읽은 마지막 메시지 번호 (chat_message.id)",
    "chat_room.junior_read": "후배가 읽은 마지막 메시지 번호",
    "chat_room.senior_left": "선배가 나갔을 때의 마지막 메시지 번호. 여기까지는 선배에게 보이지 않는다",
    "chat_room.junior_left": "후배가 나갔을 때의 마지막 메시지 번호",
    "chat_room.senior_blocked_at": "선배가 후배를 차단한 때. 비어 있으면 차단하지 않았다",
    "chat_room.junior_blocked_at": "후배가 선배를 차단한 때",
    "chat_message.side": "보낸 쪽: senior | junior",
    "chat_message.key": "보낸 화면이 붙인 이름. 다시 보내도 한 번만 들어간다",
    "chat_report.student_id": "신고한 학생",
    "chat_report.author_id": "신고당한 학생",
    "chat_report.last_id": "신고한 때의 마지막 메시지 번호",
    "chat_report.snapshot": "신고한 학생에게 보이던 최근 대화 (100개까지)",
    "student.id": "학번",
    "lecture.term": "학기. 예: 2026-2",
    "lecture.section": "분반",
    "lecture.day_night": "주 | 야 | 합 (종정시 표기)",
    "lecture.method": "대면수업 | BL | 온라인100%",
    "lecture.times": "[{day: 0(월)~6(일), start, end, place}]. start와 end는 0시부터 센 분",
    "lecture.summer": "상상더학기(여름방학) 분반",
    "lecture.raw": "학교에서 받은 그대로",
    "lecture.closed_at": "학교 목록에서 빠진 때. 비어 있으면 열려 있다",
    "lecture_unit.unit_id": "data/catalog/units.json의 units. 이름이 맞는 것이 없으면 비어 있다",
    "lecture_unit.grade": "학년. 0은 전학년",
    "student.cohort": "입학 연도",
    "student.admission_unit_id": "소속(입학 모집단위). data/catalog/units.json의 admission_units",
    "student.year": "마지막으로 로그인했을 때의 학년",
    "student.program_type": "이수 유형: conv1(융합전공Ⅰ) | conv2(융합전공Ⅱ) | intensive(심화전공)",
    "student.track1_id": "제1트랙. data/catalog/units.json의 units",
    "student.track2_id": "제2트랙. data/catalog/units.json의 units",
    "student.program_status": "confirmed(확정) | planned(온보딩에서 고름) | none(없음)",
    "student.created_at": "처음 로그인한 때",
    "onboarding.branch": "갈래: confirmed | freshman | first_year_done | undeclared | dept_major",
    "onboarding.consent": "성적·이수내역 수집·이용 동의",
    "onboarding.completed_at": "온보딩을 마친 시각. 비어 있으면 진행 중",
    "onboarding.answers": "단계에서 답한 내용 {passed, way, single, career, career_unknown, job, "
    "track1, direction, track2_ids, browse_ids, test}",
    "roadmap.kind": "explore(탐색) | main(대표) | spare(대표가 아닌 확정 로드맵) | past(지난 활동 기록)",
    "roadmap.data": "로드맵 내용. explore: {track1, track2, outline}, main과 spare: {name, plan, program?}, "
    "past: {items: [{year, term, lane, name, activity}]}",
    "saved_program.program_id": "비교과 프로그램 번호",
    "shared_roadmap.id": "공개용 번호. 다른 학생에게는 학번 대신 이 번호로 가리킨다",
    "shared_roadmap.public": "로드맵 익명 공개를 켰는지",
    "shared_roadmap.outcome": "졸업 후 진로: 재학 중 | 취업 | 진학 | 기타",
    "shared_roadmap.career": "진로 칸 {company, role} | {school, major} | {note}. 모두 links(공개용 링크)를 함께 둔다",
    "shared_roadmap.show": "더 보여줄 것 {grades}, 후배 채팅 받기 {chat}. "
    "전에 저장한 행에는 {outcome, company, role}도 있다",
    "shared_roadmap.data": "공개 내용 {tracks: [1트랙, 2트랙], terms: [{year, term, items: [...]}]}. "
    "항목은 {lane, name, tag, code, credits, unit_id, grade?}이고 grade는 성적 공개를 켰을 때만 있다",
    "shared_roadmap.year": "공개 내용을 마지막으로 만든 때의 학년",
    "shared_roadmap.published_at": "마지막으로 공개를 켠 때",
    "job_run.name": "작업 이름: programs(비교과 수집) | lectures(강의 수집) | photos(사진 정리)",
    "job_run.slot": "돌기로 한 시각 (한국 시간). 예: 2026-12-04T05:00+09:00",
    "job_run.status": "running | ok | failed | blocked(학교가 요청을 막음)",
    "job_run.detail": "결과 요약이나 실패 이유",
    "program.id": "스마트자기관리시스템의 프로그램 번호",
    "program.url": "스마트자기관리시스템의 프로그램 화면. 신청은 여기서 한다",
    "program.topic": "회차나 주제 이름",
    "program.institution": "운영 기관. 예: 행정부서 학생진로취업처",
    "program.department": "운영 부서의 세부 이름",
    "program.category": "대분류. 예: 학습역량강화, 진로·취업지원",
    "program.subcategory": "소분류. 예: 특강·워크숍, 상담·검사",
    "program.points": "비교과 포인트",
    "program.kind": "개인 | 팀",
    "program.capacity": "정원. 제한이 없으면 비운다",
    "program.apply_start": "신청 시작",
    "program.apply_end": "신청 마감",
    "program.run_start": "운영 시작",
    "program.run_end": "운영 끝",
    "program.target": "모집대상. 예: 전체 학생, 재학생",
    "program.target_grade": "대상 학년. 예: 전체 학년",
    "program.target_gender": "대상 성별. 예: 전체 성별",
    "program.target_department": "대상 학과. 예: 전체 학과",
    "program.place": "장소",
    "program.summary": "프로그램 목적 요약",
    "program.cover_url": "대표 이미지 주소 (500x296). 파일은 저장하지 않는다",
    "program.poster_urls": "본문 속 포스터 이미지 주소 목록",
    "program.hashtags": "해시태그 목록",
    "program.tags": "표시 목록. 예: 인재인증",
    "program.detail_at": "상세 화면을 읽은 시각. 비어 있으면 목록 화면의 값만 있다",
    "program.synced_at": "수집 파일에서 옮겨 담은 시각",
    "saved_program.created_at": "담은 시각",
}


def dbml_type(column) -> str:
    kind = column.type
    if isinstance(kind, Text):
        return "text"
    if isinstance(kind, String):
        return f"varchar({kind.length})"
    if isinstance(kind, Boolean):
        return "boolean"
    if isinstance(kind, Integer):
        return "integer"
    if isinstance(kind, Float):
        return "float"
    if isinstance(kind, DateTime):
        return "timestamptz" if kind.timezone else "timestamp"
    if isinstance(kind, JSON):
        return "jsonb"
    raise ValueError(f"모르는 타입: {column.name} {kind!r}")


def export() -> str:
    lines = [
        "// CourseFit 데이터베이스 (PostgreSQL)",
        "// coursefit-be/scripts/export_dbml.py가 app/db.py에서 만든 파일이다. 직접 고치지 않는다.",
        "// 기준 데이터(편성표, 졸업 기준, 트랙)는 테이블이 아니다.",
        "// coursefit-be/data/catalog의 파일에 있다.",
        "",
    ]
    refs = []
    for table in db.metadata.sorted_tables:
        composite = len(table.primary_key.columns) > 1
        lines.append(f"Table {table.name} {{")
        for column in table.columns:
            settings = []
            if column.primary_key and not composite:
                settings.append("pk")
            if column.primary_key and column.autoincrement is True:
                settings.append("increment")
            if not column.nullable and not column.primary_key:
                settings.append("not null")
            if column.server_default is not None:
                settings.append(f"default: '{column.server_default.arg}'")
            note = NOTES.get(f"{table.name}.{column.name}")
            if note:
                settings.append(f"note: '{note}'")
            suffix = f" [{', '.join(settings)}]" if settings else ""
            lines.append(f"  {column.name} {dbml_type(column)}{suffix}")
            for key in column.foreign_keys:
                action = f" [delete: {key.ondelete.lower()}]" if key.ondelete else ""
                target = key.column
                # 외래 키가 곧 기본 키면 1:1, 아니면 N:1
                mark = "-" if column.primary_key and not composite else ">"
                refs.append(f"Ref: {table.name}.{column.name} {mark} {target.table.name}.{target.name}{action}")
        indexes = [f"    ({', '.join(c.name for c in table.primary_key.columns)}) [pk]"] if composite else []
        indexes += [f"    {', '.join(c.name for c in index.columns)}" for index in sorted(table.indexes, key=str)]
        if indexes:
            lines += ["", "  indexes {", *indexes, "  }"]
        lines += ["", f"  Note: '{TABLE_NOTES[table.name]}'", "}", ""]
    return "\n".join(lines + refs) + "\n"


if __name__ == "__main__":
    OUT.write_text(export())
    print(f"{OUT} ({len(db.metadata.tables)}개 테이블)")
