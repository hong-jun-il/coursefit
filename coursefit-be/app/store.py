"""학생 쪽 상태 저장소. PostgreSQL(docker compose)에 저장한다.

라우트는 여기서 학생과 온보딩 상태를 읽어 와 고친 뒤 save로 되돌려 쓴다.
"""

import json
from datetime import UTC, datetime, timedelta, timezone
from typing import Any

from sqlalchemy import delete, func, insert, select, update
from sqlalchemy.engine import Engine
from sqlalchemy.exc import IntegrityError

from app import db
from app.catalog import DATA, get_catalog
from app.models import Activity, Onboarding, Program, Student, TakenCourse
from app.rules.flow import decide_branch

KST = timezone(timedelta(hours=9))
PROGRAM_TEXT = (
    "title",
    "url",
    "topic",
    "institution",
    "department",
    "category",
    "subcategory",
    "points",
    "kind",
    "capacity",
    "target",
    "target_grade",
    "target_gender",
    "target_department",
    "place",
    "summary",
    "cover_url",
)
PROGRAM_TIMES = ("apply_start", "apply_end", "run_start", "run_end", "detail_at")
PROGRAM_LISTS = ("poster_urls", "hashtags", "tags")


def _to_time(value: str | None) -> datetime | None:
    """ISO 문자열을 UTC 시각으로. SQLite는 시간대를 버리므로 UTC로 맞춰 넣는다."""
    return datetime.fromisoformat(value).astimezone(UTC) if value else None


def _from_time(value: datetime | None) -> str | None:
    if value is None:
        return None
    aware = value if value.tzinfo else value.replace(tzinfo=UTC)
    return aware.astimezone(KST).isoformat(timespec="seconds")


# 온보딩 행의 칼럼으로 따로 두는 값. 나머지는 answers(JSON)에 넣는다.
ONBOARDING_COLUMNS = {"branch", "consent", "completed_at"}


def load_seed_students() -> dict[str, Student]:
    """data/seed의 개발용 가상 학생."""
    raw = json.loads((DATA / "seed" / "students.json").read_text())["students"]
    return {s["id"]: Student.model_validate(s) for s in raw}


class Store:
    def __init__(self, engine: Engine | None = None) -> None:
        self.engine = engine or db.make_engine()

    # --- 준비 ---
    def ping(self) -> None:
        """DB에 가볍게 붙어 본다. 안 되면 예외가 난다 (readiness 확인용)."""
        with self.engine.connect() as conn:
            conn.execute(select(1))

    def init(self) -> None:
        """테이블이 없으면 만들고, 학생이 한 명도 없으면 시드 데이터를 넣는다."""
        db.metadata.create_all(self.engine)
        with self.engine.begin() as conn:
            if conn.execute(select(db.student.c.id).limit(1)).first() is None:
                self._insert_students(conn, load_seed_students().values())

    def reset(self) -> None:
        """모든 테이블을 비우고 시드 데이터로 다시 채운다 (테스트용)."""
        db.metadata.drop_all(self.engine)
        self.init()

    def _insert_students(self, conn: Any, students: Any) -> None:
        for s in students:
            conn.execute(
                insert(db.student).values(
                    id=s.id,
                    password_hash=s.password_hash,
                    name=s.name,
                    cohort=s.cohort,
                    admission_unit_id=s.admission_unit_id,
                    day_night=s.day_night,
                    year=s.year,
                    term=s.term,
                    calendar_year=s.calendar_year,
                    calendar_term=s.calendar_term,
                    points=s.points,
                    program_type=s.program.type,
                    track1_id=s.program.track1,
                    track2_id=s.program.track2,
                    program_status=s.program.status,
                    activities=[a.model_dump() for a in s.activities],
                    certified_slots=s.certified_slots,
                )
            )
            if s.courses:
                conn.execute(
                    insert(db.taken_course),
                    [{"student_id": s.id, **c.model_dump()} for c in s.courses],
                )

    # --- 학생 ---
    def get_student(self, student_id: str) -> Student | None:
        with self.engine.connect() as conn:
            row = conn.execute(select(db.student).where(db.student.c.id == student_id)).mappings().first()
            if row is None:
                return None
            courses = conn.execute(
                select(db.taken_course).where(db.taken_course.c.student_id == student_id).order_by(db.taken_course.c.id)
            ).mappings()
            return Student(
                id=row["id"],
                password_hash=row["password_hash"],
                name=row["name"],
                cohort=row["cohort"],
                admission_unit_id=row["admission_unit_id"],
                day_night=row["day_night"],
                year=row["year"],
                term=row["term"],
                calendar_year=row["calendar_year"],
                calendar_term=row["calendar_term"],
                points=row["points"],
                program=Program(
                    type=row["program_type"],
                    track1=row["track1_id"],
                    track2=row["track2_id"],
                    status=row["program_status"],
                ),
                activities=[Activity.model_validate(a) for a in row["activities"]],
                certified_slots=row["certified_slots"],
                courses=[
                    TakenCourse.model_validate({k: v for k, v in c.items() if k not in ("id", "student_id")})
                    for c in courses
                ],
            )

    # --- 온보딩 ---
    def get_onboarding(self, student: Student) -> Onboarding:
        """온보딩 상태. 처음이면 갈래를 정해 새로 만든다."""
        with self.engine.begin() as conn:
            row = conn.execute(select(db.onboarding).where(db.onboarding.c.student_id == student.id)).mappings().first()
            if row is None:
                ob = Onboarding(branch=decide_branch(student, get_catalog()))
                conn.execute(insert(db.onboarding).values(student_id=student.id, **self._onboarding_values(ob)))
                return ob
            completed = row["completed_at"]
            return Onboarding.model_validate(
                {
                    **row["answers"],
                    "branch": row["branch"],
                    "consent": row["consent"],
                    "completed_at": completed.isoformat(timespec="seconds") if completed else None,
                }
            )

    @staticmethod
    def _onboarding_values(ob: Onboarding) -> dict[str, Any]:
        return {
            "branch": ob.branch,
            "consent": ob.consent,
            "completed_at": datetime.fromisoformat(ob.completed_at) if ob.completed_at else None,
            "answers": ob.model_dump(mode="json", exclude=ONBOARDING_COLUMNS),
        }

    def save(self, student: Student, ob: Onboarding) -> None:
        """온보딩에서 고친 내용(답한 것, 정한 트랙과 이수 유형)을 되돌려 쓴다."""
        with self.engine.begin() as conn:
            conn.execute(
                update(db.onboarding)
                .where(db.onboarding.c.student_id == student.id)
                .values(**self._onboarding_values(ob))
            )
            conn.execute(
                update(db.student)
                .where(db.student.c.id == student.id)
                .values(
                    program_type=student.program.type,
                    track1_id=student.program.track1,
                    track2_id=student.program.track2,
                    program_status=student.program.status,
                )
            )

    def complete(self, student: Student, ob: Onboarding, roadmaps: list[dict]) -> None:
        """온보딩을 마친다: 만든 로드맵을 저장하고 완료 시각을 남긴다."""
        ob.completed_at = datetime.now(UTC).isoformat(timespec="seconds")
        with self.engine.begin() as conn:
            conn.execute(delete(db.roadmap).where(db.roadmap.c.student_id == student.id))
            conn.execute(
                insert(db.roadmap),
                [{"student_id": student.id, "kind": r["kind"], "data": r} for r in roadmaps],
            )
        self.save(student, ob)

    # --- 비교과 프로그램 ---
    def sync_programs(self, rows: list[dict[str, Any]]) -> int:
        """수집 파일의 프로그램을 테이블에 옮겨 담는다. 있으면 고치고 없으면 넣는다.

        파일에서 빠진 프로그램은 지우지 않는다. 학생이 담아 둔 프로그램이 사라지면 안 되기 때문이다.
        """
        now = datetime.now(UTC)
        values = [
            {
                **{name: row.get(name) for name in PROGRAM_TEXT},
                **{name: _to_time(row.get(name)) for name in PROGRAM_TIMES},
                **{name: row.get(name) or [] for name in PROGRAM_LISTS},
                "id": row["id"],
                "synced_at": now,
            }
            for row in rows
        ]
        with self.engine.begin() as conn:
            known = {r[0] for r in conn.execute(select(db.program.c.id))}
            fresh = [v for v in values if v["id"] not in known]
            if fresh:
                conn.execute(insert(db.program), fresh)
            for value in values:
                if value["id"] in known:
                    conn.execute(update(db.program).where(db.program.c.id == value["id"]).values(**value))
        return len(values)

    def prune_programs(self, before: datetime) -> int:
        """운영이 before보다 먼저 끝난 프로그램을 지운다. 돌려주는 값: 지운 건수.

        누군가 담아 둔 프로그램과 끝나는 날을 모르는 프로그램은 지우지 않는다.
        """
        kept = select(db.saved_program.c.program_id)
        old = (db.program.c.run_end < before) & db.program.c.id.not_in(kept)
        with self.engine.begin() as conn:
            return conn.execute(delete(db.program).where(old)).rowcount

    def programs(self) -> list[dict[str, Any]]:
        """모든 프로그램. 시각은 한국 시간의 ISO 문자열로 돌려준다."""
        with self.engine.connect() as conn:
            rows = conn.execute(select(db.program).order_by(db.program.c.id)).mappings().all()
        return [{**row, **{name: _from_time(row[name]) for name in (*PROGRAM_TIMES, "synced_at")}} for row in rows]

    def programs_synced_at(self) -> str | None:
        """프로그램을 마지막으로 옮겨 담은 시각."""
        with self.engine.connect() as conn:
            latest = conn.execute(select(func.max(db.program.c.synced_at))).scalar()
        return _from_time(latest)

    def program(self, program_id: int) -> dict[str, Any] | None:
        with self.engine.connect() as conn:
            row = conn.execute(select(db.program).where(db.program.c.id == program_id)).mappings().first()
        if row is None:
            return None
        return {**row, **{name: _from_time(row[name]) for name in (*PROGRAM_TIMES, "synced_at")}}

    def program_exists(self, program_id: int) -> bool:
        return self.program(program_id) is not None

    # --- 정해진 시각에 도는 작업 ---
    def claim_job(self, name: str, slot: str) -> bool:
        """이 회차를 내가 맡는다. 이미 누가 맡았으면(또는 끝냈으면) False."""
        try:
            with self.engine.begin() as conn:
                conn.execute(
                    insert(db.job_run).values(name=name, slot=slot, started_at=datetime.now(UTC), status="running")
                )
        except IntegrityError:
            return False
        return True

    def finish_job(self, name: str, slot: str, status: str, detail: str) -> None:
        with self.engine.begin() as conn:
            conn.execute(
                update(db.job_run)
                .where((db.job_run.c.name == name) & (db.job_run.c.slot == slot))
                .values(status=status, detail=detail[:2000], finished_at=datetime.now(UTC))
            )

    def job_runs(self, name: str, limit: int = 10) -> list[dict[str, Any]]:
        """최근 실행 기록 (가장 최근 것부터)."""
        with self.engine.connect() as conn:
            rows = conn.execute(
                select(db.job_run).where(db.job_run.c.name == name).order_by(db.job_run.c.slot.desc()).limit(limit)
            ).mappings()
            return [
                {**row, "started_at": _from_time(row["started_at"]), "finished_at": _from_time(row["finished_at"])}
                for row in rows
            ]

    # --- 담아 둔 비교과 ---
    def saved_programs(self, student_id: str) -> set[int]:
        with self.engine.connect() as conn:
            rows = conn.execute(
                select(db.saved_program.c.program_id).where(db.saved_program.c.student_id == student_id)
            )
            return {r[0] for r in rows}

    def set_program_saved(self, student_id: str, program_id: int, saved: bool) -> None:
        mine = (db.saved_program.c.student_id == student_id) & (db.saved_program.c.program_id == program_id)
        with self.engine.begin() as conn:
            conn.execute(delete(db.saved_program).where(mine))
            if saved:
                conn.execute(
                    insert(db.saved_program).values(
                        student_id=student_id, program_id=program_id, created_at=datetime.now(UTC)
                    )
                )

    def replace_roadmap(self, student_id: str, kind: str, data: dict[str, Any]) -> None:
        """저장된 로드맵의 내용을 바꾼다 (계획에서 항목을 빼거나 넣었을 때)."""
        with self.engine.begin() as conn:
            conn.execute(
                update(db.roadmap)
                .where((db.roadmap.c.student_id == student_id) & (db.roadmap.c.kind == kind))
                .values(data=data)
            )

    def roadmaps(self, student_id: str) -> list[dict]:
        with self.engine.connect() as conn:
            rows = conn.execute(
                select(db.roadmap.c.data).where(db.roadmap.c.student_id == student_id).order_by(db.roadmap.c.id)
            )
            return [r[0] for r in rows]


store = Store()
