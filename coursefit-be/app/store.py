"""학생 쪽 상태 저장소. PostgreSQL(docker compose)에 저장한다.

라우트는 여기서 학생과 온보딩 상태를 읽어 와 고친 뒤 save로 되돌려 쓴다.
"""

import json
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import delete, insert, select, update
from sqlalchemy.engine import Engine

from app import db
from app.catalog import DATA, get_catalog
from app.models import Activity, Onboarding, Program, Student, TakenCourse
from app.rules.flow import decide_branch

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

    def roadmaps(self, student_id: str) -> list[dict]:
        with self.engine.connect() as conn:
            rows = conn.execute(
                select(db.roadmap.c.data).where(db.roadmap.c.student_id == student_id).order_by(db.roadmap.c.id)
            )
            return [r[0] for r in rows]


store = Store()
