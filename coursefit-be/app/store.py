"""학생 쪽 상태 저장소. PostgreSQL(docker compose)에 저장한다.

라우트는 여기서 학생과 온보딩 상태를 읽어 와 고친 뒤 save로 되돌려 쓴다.
"""

from collections.abc import Callable
from datetime import UTC, datetime, timedelta, timezone
from typing import Any, Literal

from sqlalchemy import ColumnElement, and_, case, delete, false, func, insert, or_, select, true, tuple_, update
from sqlalchemy.dialects.postgresql import insert as upsert
from sqlalchemy.engine import Connection, Engine
from sqlalchemy.exc import IntegrityError

from app import db, demo
from app.catalog import get_catalog
from app.lectures import Lectures, check, verify
from app.models import Onboarding, PastActivity, Program, Student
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
    """ISO 문자열을 UTC 시각으로."""
    return datetime.fromisoformat(value).astimezone(UTC) if value else None


def _aware(value: datetime) -> datetime:
    """DB에서 읽은 시각을 시간대가 있는 시각으로. 시간대가 없으면 UTC로 본다."""
    return value if value.tzinfo else value.replace(tzinfo=UTC)


def _from_time(value: datetime | None) -> str | None:
    if value is None:
        return None
    aware = value if value.tzinfo else value.replace(tzinfo=UTC)
    return aware.astimezone(KST).isoformat(timespec="seconds")


CONFIRMED = ("main", "spare")  # 확정 로드맵의 종류: 대표, 그 밖


def _roadmap_data(row: dict[str, Any]) -> dict[str, Any]:
    """로드맵 행에 넣을 내용. 번호와 종류는 칼럼에 있다."""
    return {k: v for k, v in row.items() if k not in ("id", "kind")}


def _legacy_mark(item: dict[str, Any]) -> dict[str, Any]:
    """예전 과목 항목의 이유 글자(reason)를 지금의 구분값(category, slot, new_area)으로 바꾼다."""
    reason, name = item["reason"] or "", item["name"]
    if "졸업학점" in reason:
        return {"category": "일선"}
    slot = 2 if reason.startswith("2트랙") else 1
    if reason.startswith(("1트랙", "2트랙", "전공")):
        category = "전기" if "전공기초" in reason else "전필" if "전공필수" in reason else "전선"
        return {"category": category, "slot": slot}
    if name == "선택필수교양":
        return {"category": "선필교", **({"new_area": True} if reason == "새 분야에서 듣기" else {})}
    if name == "교양필수" or reason.startswith("교양필수"):
        return {"category": "교필"}
    return {}


def _roadmap_from_row(data: dict[str, Any]) -> dict[str, Any]:
    """저장된 로드맵 내용. 2026-12-19 전에 저장한 계획은 항목마다 이유 글자(reason)와 편성 학기 글자(offered)가
    있었다. 그 글자를 빼고, 과목이 무엇을 채우는지는 구분값으로 바꿔 읽는다.
    """
    for term in data.get("plan", {}).get("terms", []):
        for i, item in enumerate(term["items"]):
            if "reason" in item or "offered" in item:
                mark = _legacy_mark(item) if item["lane"] == "교과" and "reason" in item else {}
                rest = {k: v for k, v in item.items() if k not in ("reason", "offered")}
                term["items"][i] = {**rest, **mark}
    return data


# 온보딩 행의 칼럼으로 따로 두는 값. 나머지는 answers(JSON)에 넣는다.
# 견줄 선배의 범위: 내 조합, 1트랙이 나와 같은 사람, 내 1트랙이나 내 2트랙을 (1트랙이든 2트랙이든) 하는 사람
SeniorGroup = Literal["combo", "same_track1", "track1", "track2"]
ONBOARDING_COLUMNS = {"branch", "consent", "completed_at"}


def _shared_tracks() -> list[ColumnElement[str]]:
    """공개한 로드맵의 1트랙과 2트랙 (쿼리의 식). 로드맵에 적힌 조합이 학생의 트랙보다 앞선다 (rules/roadmaps.py)."""
    s, tracks = db.student.c, db.shared_roadmap.c.data["tracks"]
    own = func.jsonb_typeof(tracks) == "array"
    return [case((own, tracks[i].astext), else_=column) for i, column in enumerate((s.track1_id, s.track2_id))]


def _same_combo(me: dict[str, Any]) -> ColumnElement[bool]:
    """1트랙과 2트랙이 나와 같은 공개 로드맵인지 (순서는 보지 않는다). rules/seniors.py의 same_combo와 같게 본다."""
    mine = {me["track1_id"], me["track2_id"]} - {None}
    if not mine:
        return false()
    tracks = _shared_tracks()
    return and_(
        *(or_(*(t == unit for t in tracks)) for unit in mine),
        *(or_(t.is_(None), t.in_(mine)) for t in tracks),
    )


def _in_scope(me: dict[str, Any], scope: str) -> ColumnElement[bool]:
    """랭킹 범위에 드는 공개 로드맵인지 (쿼리의 조건): 학교 전체, 내 학부(같은 소속), 내 조합."""
    if scope == "division":
        return db.student.c.admission_unit_id == me["admission_unit_id"]
    return _same_combo(me) if scope == "combo" else true()


def _in_group(me: dict[str, Any], group: SeniorGroup) -> ColumnElement[bool]:
    """견줄 선배인지 (쿼리의 조건). 내게 그 트랙이 없으면 아무도 아니다."""
    if group == "combo":
        return _same_combo(me)
    unit = me["track2_id"] if group == "track2" else me["track1_id"]
    if not unit:
        return false()
    first, second = _shared_tracks()
    return first == unit if group == "same_track1" else or_(first == unit, second == unit)


class Store:
    def __init__(self, engine: Engine | None = None) -> None:
        self.engine = engine or db.make_engine()

    # --- 준비 ---
    def ping(self) -> None:
        """DB에 가볍게 붙어 본다. 안 되면 예외가 난다 (readiness 확인용)."""
        with self.engine.connect() as conn:
            conn.execute(select(1))

    def init(self) -> None:
        """테이블이 없으면 만든다."""
        db.metadata.create_all(self.engine)

    def reset(self) -> None:
        """모든 테이블을 지우고 빈 테이블로 다시 만든다 (테스트와 scripts/reset_db.py용)."""
        db.metadata.drop_all(self.engine)
        self.init()

    # --- 학생 ---
    def get_program(self, student_id: str) -> Program | None:
        """학생이 정해 둔 이수 유형과 트랙. 학생 자리가 없으면 None."""
        with self.engine.connect() as conn:
            row = conn.execute(select(db.student).where(db.student.c.id == student_id)).mappings().first()
        if row is None:
            return None
        return Program(
            type=row["program_type"], track1=row["track1_id"], track2=row["track2_id"], status=row["program_status"]
        )

    def upsert_student(self, s: Student) -> None:
        """로그인한 학생의 자리를 만든다. 이름, 이수 과목, 성적, 포인트는 넣지 않는다.

        온보딩 답과 로드맵을 학번에 매어 두려면 학생 행이 있어야 해서, 소속과 학년, 트랙만 둔다.
        종정시에 트랙이 확정돼 있으면 그 값으로 맞추고, 아니면 온보딩에서 정한 트랙을 그대로 둔다.
        """
        profile = {"cohort": s.cohort, "admission_unit_id": s.admission_unit_id, "year": s.year}
        program = {
            "program_type": s.program.type,
            "track1_id": s.program.track1,
            "track2_id": s.program.track2,
            "program_status": s.program.status,
        }
        with self.engine.begin() as conn:
            if conn.execute(select(db.student.c.id).where(db.student.c.id == s.id)).first() is None:
                conn.execute(insert(db.student).values(id=s.id, created_at=datetime.now(UTC), **profile, **program))
                return
            confirmed = program if s.program.status == "confirmed" else {}
            conn.execute(update(db.student).where(db.student.c.id == s.id).values(**profile, **confirmed))

    def old_demos(self) -> list[str]:
        """지울 데모 학생: 들어온 지 오래됐거나 최근에 들어온 KEEP명에 들지 않는 학생. 오래된 순서로 SWEEP명까지."""
        s = db.student
        newest = func.row_number().over(order_by=s.c.created_at.desc()).label("newest")
        demos = select(s.c.id, s.c.created_at, newest).where(s.c.id.startswith(demo.PREFIX)).subquery()
        old = (demos.c.newest > demo.keep()) | (demos.c.created_at < datetime.now(UTC) - demo.KEEP_FOR)
        query = select(demos.c.id).where(old).order_by(demos.c.created_at).limit(demo.SWEEP)
        with self.engine.connect() as conn:
            return list(conn.execute(query).scalars())

    # --- 온보딩 ---
    def consented(self, student_id: str) -> bool:
        """수집·이용에 동의한 적이 있는가."""
        with self.engine.connect() as conn:
            row = conn.execute(select(db.onboarding.c.consent).where(db.onboarding.c.student_id == student_id)).first()
        return bool(row and row[0])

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
            self._save(conn, student, ob)

    def _save(self, conn: Connection, student: Student, ob: Onboarding) -> None:
        conn.execute(
            update(db.onboarding).where(db.onboarding.c.student_id == student.id).values(**self._onboarding_values(ob))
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
        """온보딩을 마친다: 만든 로드맵을 저장하고 완료 시각을 남긴다.

        다른 탭이나 기기에서 이미 마쳤으면 아무것도 바꾸지 않는다. 그 뒤로 학생이 고친 로드맵이 지워지기 때문이다.
        """
        with self.engine.begin() as conn:
            mine = db.onboarding.c.student_id == student.id
            # 두 탭에서 한꺼번에 보내도 하나만 저장되게 행을 잠그고 본다
            done = conn.execute(select(db.onboarding.c.completed_at).where(mine).with_for_update()).scalar_one()
            if done is not None:
                ob.completed_at = done.isoformat(timespec="seconds")
                return
            ob.completed_at = datetime.now(UTC).isoformat(timespec="seconds")
            conn.execute(delete(db.roadmap).where(db.roadmap.c.student_id == student.id))
            conn.execute(
                insert(db.roadmap),
                [{"student_id": student.id, "kind": r["kind"], "data": r} for r in roadmaps],
            )
            self._save(conn, student, ob)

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

    # --- 개설 강의 ---
    def lecture_terms(self) -> list[str]:
        """강의가 있는 학기, 최근 학기부터."""
        with self.engine.connect() as conn:
            terms = conn.execute(select(db.lecture.c.term).distinct()).scalars().all()
        return sorted(terms, reverse=True)

    def lectures(self, term: str, ids: list[int] | None = None) -> list[dict[str, Any]]:
        """한 학기의 열린 분반과 그 분반이 열린 트랙들. 상상더학기(여름) 분반은 뺀다.

        ids를 주면 그 분반만 준다 (닫힌 분반도).
        """
        lec, unit = db.lecture, db.lecture_unit
        cols = [lec.c[k] for k in ("id", "code", "section", "name", "day_night", "method", "professor", "online_hours")]
        cols += [lec.c.times, lec.c.grade_limit, lec.c.remark, lec.c.closed_at]
        query = select(*cols).where(lec.c.term == term)
        query = (
            query.where(lec.c.id.in_(ids)) if ids is not None else query.where(lec.c.closed_at.is_(None), ~lec.c.summer)
        )
        with self.engine.connect() as conn:
            rows = [dict(r) for r in conn.execute(query.order_by(lec.c.name, lec.c.code, lec.c.section)).mappings()]
            found = [r["id"] for r in rows]
            units: dict[int, list[dict[str, Any]]] = {}
            for u in conn.execute(
                select(unit).where(unit.c.lecture_id.in_(found)).order_by(unit.c.major_code)
            ).mappings():
                units.setdefault(u["lecture_id"], []).append(
                    {k: u[k] for k in ("unit_id", "major_name", "category", "grade", "credits")}
                )
        for r in rows:
            r["units"] = units.get(r["id"], [])
            r["closed"] = r.pop("closed_at") is not None
        return rows

    def timetable_ids(self, student_id: str, term: str) -> list[int]:
        """그 학기 시간표에 담은 분반."""
        tt, tl = db.timetable, db.timetable_lecture
        with self.engine.connect() as conn:
            query = select(tl.c.lecture_id).join(tt, tt.c.id == tl.c.timetable_id)
            return list(conn.execute(query.where(tt.c.student_id == student_id, tt.c.term == term)).scalars())

    def picked_counts(self, viewer: str, term: str) -> dict[int, int]:
        """그 학기에 분반마다 시간표에 담은 사람 수. 아무도 담지 않은 분반은 없다."""
        tt, tl = db.timetable, db.timetable_lecture
        query = select(tl.c.lecture_id, func.count()).join(tt, tt.c.id == tl.c.timetable_id)
        with self.engine.connect() as conn:
            shown = (tt.c.term == term) & demo.visible(tt.c.student_id, viewer)
            rows = conn.execute(query.where(shown).group_by(tl.c.lecture_id))
            return {lecture_id: count for lecture_id, count in rows}

    def set_timetable(self, student_id: str, term: str, lecture_ids: list[int]) -> None:
        """그 학기 시간표의 분반을 통째로 바꾼다."""
        tt, tl = db.timetable, db.timetable_lecture
        now = datetime.now(UTC)
        with self.engine.begin() as conn:
            statement = upsert(tt).values(student_id=student_id, term=term, updated_at=now)
            conn.execute(
                statement.on_conflict_do_update(index_elements=["student_id", "term"], set_={"updated_at": now})
            )
            tid = conn.execute(select(tt.c.id).where(tt.c.student_id == student_id, tt.c.term == term)).scalar_one()
            conn.execute(delete(tl).where(tl.c.timetable_id == tid))
            if lecture_ids:
                conn.execute(insert(tl), [{"timetable_id": tid, "lecture_id": i} for i in dict.fromkeys(lecture_ids)])

    def has_lectures(self, term: str) -> bool:
        """그 학기의 강의가 하나라도 DB에 있는지."""
        with self.engine.connect() as conn:
            return conn.execute(select(db.lecture.c.id).where(db.lecture.c.term == term)).first() is not None

    def sync_lectures(self, new: Lectures, confirmed: bool = False) -> dict[str, Any]:
        """한 학기의 강의를 새로 받은 것으로 바꾼다. 한 번에 모두 바뀌거나, 하나도 바뀌지 않는다.

        받은 목록에 없는 분반은 closed_at을 적고, 다시 나타나면 비운다. 읽지 못한 분반은 이전 값을 그대로 둔다.
        넣으면 안 되는 데이터면 LecturesRejected가 나고 이전 데이터가 남는다 (app/lectures.py의 check, verify).
        강의가 있던 전공이 정말 없어진 것을 사람이 확인했으면 confirmed로 넣는다.
        """
        now = datetime.now(UTC)
        lec, unit = db.lecture, db.lecture_unit
        with self.engine.begin() as conn:
            open_now = (lec.c.term == new.term) & lec.c.closed_at.is_(None)
            old = conn.execute(select(lec).where(open_now)).mappings().all()
            per_major = (
                select(unit.c.major_code, func.max(unit.c.major_name), func.count())
                .join(lec, lec.c.id == unit.c.lecture_id)
                .group_by(unit.c.major_code)
            )
            majors = {code: (name, count) for code, name, count in conn.execute(per_major.where(open_now))}
            shrunk = check(new, old, majors, confirmed)
            values = [
                {
                    **{k: v for k, v in row.items() if k != "units"},
                    "term": new.term,
                    "synced_at": now,
                    "closed_at": None,
                }
                for row in new.rows
            ]
            keys = ("term", "code", "section")
            statement = upsert(lec)
            changed = {c: statement.excluded[c] for c in values[0] if c not in keys}
            conn.execute(statement.on_conflict_do_update(index_elements=keys, set_=changed), values)
            ids = {
                (code, section): id_
                for id_, code, section in conn.execute(
                    select(lec.c.id, lec.c.code, lec.c.section).where(lec.c.term == new.term)
                )
            }
            mine = {ids[row["code"], row["section"]]: row["units"] for row in new.rows}
            conn.execute(delete(unit).where(unit.c.lecture_id.in_(mine)))
            conn.execute(insert(unit), [{**u, "lecture_id": id_} for id_, units in mine.items() for u in units])
            just_now = (lec.c.term == new.term) & (lec.c.synced_at == now)
            saved = {code: count for code, _, count in conn.execute(per_major.where(just_now))}
            # 안 맞으면 여기까지 넣은 것도 모두 되돌린다
            verify(new, saved, conn.execute(select(lec).where(just_now)).mappings().all())
            gone = open_now & (lec.c.synced_at < now)
            if new.problems:
                gone &= tuple_(lec.c.code, lec.c.section).not_in(list(new.problems))
            closed = conn.execute(update(lec).where(gone).values(closed_at=now)).rowcount
        return {
            "before": len(old),
            "saved": len(new.rows),
            "closed": closed,
            "problems": len(new.problems),
            "shrunk": shrunk,
        }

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

    def roadmaps(self, student_id: str) -> list[dict]:
        with self.engine.connect() as conn:
            rows = conn.execute(
                select(db.roadmap.c.kind, db.roadmap.c.data)
                .where(db.roadmap.c.student_id == student_id)
                .order_by(db.roadmap.c.id)
            )
            return [{**_roadmap_from_row(r.data), "kind": r.kind} for r in rows]

    # --- 확정 로드맵 (세 개까지. 하나가 대표다) ---
    def my_roadmaps(self, student_id: str) -> list[dict[str, Any]]:
        """확정 로드맵들을 만든 순으로. 온보딩에서 만든 것은 이름이 없어서 "로드맵 1"로 부른다."""
        t = db.roadmap
        with self.engine.connect() as conn:
            rows = conn.execute(
                select(t.c.id, t.c.kind, t.c.data)
                .where((t.c.student_id == student_id) & t.c.kind.in_(CONFIRMED))
                .order_by(t.c.id)
            )
            return [{"name": "로드맵 1", **_roadmap_from_row(r.data), "id": r.id, "kind": r.kind} for r in rows]

    def add_roadmap(self, student_id: str, data: dict[str, Any]) -> int:
        """대표가 아닌 로드맵을 하나 더한다."""
        with self.engine.begin() as conn:
            query = insert(db.roadmap).values(student_id=student_id, kind="spare", data=_roadmap_data(data))
            return int(conn.execute(query.returning(db.roadmap.c.id)).scalar_one())

    def update_roadmap(self, student_id: str, row: dict[str, Any]) -> None:
        """my_roadmaps에서 읽은 로드맵을 고쳐서 되돌려 쓴다 (이름, 계획). 대표인지는 바꾸지 않는다."""
        t = db.roadmap
        with self.engine.begin() as conn:
            conn.execute(
                update(t).where((t.c.id == row["id"]) & (t.c.student_id == student_id)).values(data=_roadmap_data(row))
            )

    def set_main_roadmap(self, student_id: str, roadmap_id: int) -> None:
        """대표 로드맵을 바꾼다. 있던 대표는 보통 로드맵이 된다."""
        t = db.roadmap
        mine = (t.c.student_id == student_id) & t.c.kind.in_(CONFIRMED)
        with self.engine.begin() as conn:
            conn.execute(update(t).where(mine).values(kind="spare"))
            changed = conn.execute(update(t).where(mine & (t.c.id == roadmap_id)).values(kind="main"))
            if changed.rowcount != 1:
                raise LookupError("없는 로드맵")  # 되돌린다. 대표는 늘 하나 있어야 한다

    def delete_roadmap(self, student_id: str, roadmap_id: int) -> None:
        """대표가 아닌 로드맵을 지운다."""
        t = db.roadmap
        with self.engine.begin() as conn:
            conn.execute(
                delete(t).where((t.c.student_id == student_id) & (t.c.id == roadmap_id) & (t.c.kind == "spare"))
            )

    def past_activities(self, student_id: str) -> list[PastActivity]:
        """학생이 지난 학기에 했다고 적은 활동. 모든 로드맵이 함께 쓴다."""
        with self.engine.connect() as conn:
            return self._past_activities(conn, student_id)

    @staticmethod
    def _past_activities(conn: Connection, student_id: str) -> list[PastActivity]:
        # 학생당 한 줄이지만, 잠그지 않고 저장하던 때(2026-12-22 전)에 두 줄이 된 학생이 있을 수 있다. 나중 것을 쓴다
        t = db.roadmap
        mine = select(t.c.data).where((t.c.student_id == student_id) & (t.c.kind == "past"))
        data = conn.execute(mine.order_by(t.c.id.desc()).limit(1)).scalar_one_or_none()
        return [PastActivity.model_validate(i) for i in (data or {}).get("items", [])]

    def change_past_activities(
        self, student_id: str, change: Callable[[list[PastActivity]], list[PastActivity]]
    ) -> None:
        """지난 활동을 고친다. change는 지금 목록을 받아 새 목록을 돌려준다.

        연달아 누르거나 두 기기에서 거의 동시에 고쳐도 차례로 반영되게, 학생 행을 잠그고 그때의 목록을 읽어 고친다.
        """
        t = db.roadmap
        with self.engine.begin() as conn:
            conn.execute(select(db.student.c.id).where(db.student.c.id == student_id).with_for_update())
            items = change(self._past_activities(conn, student_id))
            conn.execute(delete(t).where((t.c.student_id == student_id) & (t.c.kind == "past")))
            if items:
                data = {"items": [i.model_dump() for i in items]}
                conn.execute(insert(t).values(student_id=student_id, kind="past", data=data))

    # --- 선배 로드맵 (학생이 공개한 로드맵) ---
    def share_settings(self, student_id: str) -> dict[str, Any] | None:
        """내 공개 설정. 한 번도 저장하지 않았으면 None."""
        with self.engine.connect() as conn:
            row = conn.execute(select(db.shared_roadmap).where(db.shared_roadmap.c.student_id == student_id))
            found = row.mappings().first()
        return self._shared(found) if found else None

    def put_share_settings(
        self, student_id: str, public: bool, outcome: str, career: dict[str, Any], show: dict[str, bool]
    ) -> None:
        """공개 설정을 저장한다. 공개를 끄면 공개 내용을 비우고, 그 로드맵의 저장을 지운다."""
        now = datetime.now(UTC)
        values = {"public": public, "outcome": outcome, "career": career, "show": show, "updated_at": now}
        table = db.shared_roadmap
        with self.engine.begin() as conn:
            row = conn.execute(select(table).where(table.c.student_id == student_id)).mappings().first()
            if row is None:
                conn.execute(
                    insert(table).values(
                        student_id=student_id,
                        data={"terms": []},
                        year=1,
                        term=1,
                        published_at=now if public else None,
                        **values,
                    )
                )
                return
            if public and not row["public"]:
                values["published_at"] = now
            if not public:
                values["data"] = {"terms": []}
                conn.execute(delete(db.roadmap_save).where(db.roadmap_save.c.shared_id == row["id"]))
            conn.execute(update(table).where(table.c.id == row["id"]).values(**values))

    def put_shared_data(self, student_id: str, data: dict[str, Any], year: int, term: int) -> None:
        """공개 중인 로드맵의 내용을 바꾼다. 공개하지 않았으면 아무것도 하지 않는다."""
        table = db.shared_roadmap
        with self.engine.begin() as conn:
            conn.execute(
                update(table)
                .where((table.c.student_id == student_id) & table.c.public.is_(True))
                .values(data=data, year=year, term=term, updated_at=datetime.now(UTC))
            )

    def _shared_query(self) -> Any:
        s, t = db.student, db.shared_roadmap
        return select(t, s.c.cohort, s.c.admission_unit_id, s.c.track1_id, s.c.track2_id).join(
            s, s.c.id == t.c.student_id
        )

    @staticmethod
    def _shared(row: Any) -> dict[str, Any]:
        out = dict(row)
        for key in ("published_at", "updated_at"):
            if out.get(key) is not None:
                out[key] = _aware(out[key])
        tracks = (out.get("data") or {}).get("tracks")
        if tracks and "track1_id" in out:
            # 공개한 로드맵이 실제 트랙과 다른 조합일 수 있다 (rules/roadmaps.py)
            out["track1_id"], out["track2_id"] = tracks
        return out

    @staticmethod
    def _seniors(viewer: str, me: dict[str, Any], group: SeniorGroup) -> ColumnElement[bool]:
        """viewer에게 보이는, 그 범위에 드는 다른 학생의 공개 로드맵 (쿼리의 조건)."""
        table = db.shared_roadmap
        shown = table.c.public.is_(True) & demo.visible(table.c.student_id, viewer)
        return and_(shown, table.c.student_id != viewer, _in_group(me, group))

    def senior_roadmaps(self, viewer: str, me: dict[str, Any], group: SeniorGroup) -> list[dict[str, Any]]:
        """그 범위의 선배들이 공개한 로드맵. 내용(data)까지 읽는다."""
        query = self._shared_query().where(self._seniors(viewer, me, group)).order_by(db.shared_roadmap.c.id)
        with self.engine.connect() as conn:
            return [self._shared(r) for r in conn.execute(query).mappings()]

    def senior_careers(self, viewer: str, me: dict[str, Any], group: SeniorGroup) -> list[dict[str, Any]]:
        """그 범위의 선배들이 공개한 진로. 큰 내용(data)은 읽지 않는다."""
        t = db.shared_roadmap.c
        query = select(t.outcome, t.career, t.show, t.year, t.term, db.student.c.cohort)
        query = query.join(db.student, db.student.c.id == t.student_id)
        with self.engine.connect() as conn:
            rows = conn.execute(query.where(self._seniors(viewer, me, group)).order_by(t.id)).mappings()
            return [dict(r) for r in rows]

    def count_seniors(self, viewer: str, me: dict[str, Any], group: SeniorGroup) -> int:
        """그 범위에서 로드맵을 공개한 선배의 수."""
        t = db.shared_roadmap.c
        query = select(func.count()).select_from(db.shared_roadmap).join(db.student, db.student.c.id == t.student_id)
        with self.engine.connect() as conn:
            return int(conn.execute(query.where(self._seniors(viewer, me, group))).scalar_one())

    def shared_roadmap(self, viewer: str, shared_id: int) -> dict[str, Any] | None:
        """공개 중인 로드맵 하나. 없거나 공개를 껐거나 viewer에게 보이지 않으면 None."""
        table = db.shared_roadmap
        shown = table.c.public.is_(True) & demo.visible(table.c.student_id, viewer)
        with self.engine.connect() as conn:
            row = conn.execute(self._shared_query().where((table.c.id == shared_id) & shown)).mappings().first()
        return self._shared(row) if row else None

    def shared_roadmaps_of(self, student_ids: set[str]) -> dict[str, dict[str, Any]]:
        """이 학생들이 공개 중인 로드맵을 학번으로 찾는다. 공개하지 않은 학생은 빠진다."""
        if not student_ids:
            return {}
        table = db.shared_roadmap
        query = self._shared_query().where(table.c.student_id.in_(student_ids) & table.c.public.is_(True))
        with self.engine.connect() as conn:
            return {r["student_id"]: self._shared(r) for r in conn.execute(query).mappings()}

    def ranked_roadmaps(
        self, viewer: str, me: dict[str, Any], scope: str, recent: bool, offset: int, limit: int
    ) -> tuple[bool, list[dict[str, Any]]]:
        """랭킹의 한 쪽: 저장 수로 순위를 매겼는지와, offset번째부터 limit개의 공개 로드맵(saves는 저장된 수).

        내용(data)이 커서 전부 읽지 않고 DB에서 거르고 세우고 자른다.
        저장 수가 같으면 먼저 공개한 순이다. recent이거나 아무도 저장하지 않았으면 최근에 공개한 순이다.
        """
        table, save = db.shared_roadmap, db.roadmap_save
        shown = table.c.public.is_(True) & demo.visible(table.c.student_id, viewer) & _in_scope(me, scope)
        counted = demo.visible(save.c.student_id, viewer)
        saves = (
            select(save.c.shared_id, func.count().label("saves")).where(counted).group_by(save.c.shared_id).subquery()
        )
        total = func.coalesce(saves.c.saves, 0)
        base = self._shared_query().where(shown)
        with self.engine.connect() as conn:
            anyone = base.join(save, save.c.shared_id == table.c.id).where(counted)
            ranked = not recent and conn.execute(select(anyone.exists())).scalar_one()
            newest = (table.c.published_at.desc(), table.c.id.desc())
            order = (total.desc(), table.c.published_at.asc(), table.c.id.asc()) if ranked else newest
            query = base.add_columns(total.label("saves")).outerjoin(saves, saves.c.shared_id == table.c.id)
            rows = conn.execute(query.order_by(*order).offset(offset).limit(limit)).mappings()
            return ranked, [self._shared(r) for r in rows]

    def saved_roadmaps(self, student_id: str) -> list[tuple[int, datetime]]:
        """내가 저장한 로드맵 (번호, 저장한 때). 최근에 저장한 순."""
        save = db.roadmap_save
        with self.engine.connect() as conn:
            rows = conn.execute(
                select(save.c.shared_id, save.c.created_at)
                .where(save.c.student_id == student_id)
                .order_by(save.c.created_at.desc())
            )
            return [(r[0], _aware(r[1])) for r in rows]

    def save_status(self, student_id: str, shared_id: int) -> dict[str, Any]:
        """로드맵 하나를 내가 저장했는지와, 지금까지 저장된 수."""
        save = db.roadmap_save
        shown = (save.c.shared_id == shared_id) & demo.visible(save.c.student_id, student_id)
        with self.engine.connect() as conn:
            ids = set(conn.execute(select(save.c.student_id).where(shown)).scalars())
        return {"saved": student_id in ids, "saved_count": len(ids)}

    def set_roadmap_saved(self, student_id: str, shared_id: int, on: bool) -> None:
        """선배 로드맵을 저장한다. on이 False면 취소한다."""
        table = db.roadmap_save
        mine = (table.c.student_id == student_id) & (table.c.shared_id == shared_id)
        with self.engine.begin() as conn:
            conn.execute(delete(table).where(mine))
            if on:
                conn.execute(
                    insert(table).values(student_id=student_id, shared_id=shared_id, created_at=datetime.now(UTC))
                )


store = Store()
