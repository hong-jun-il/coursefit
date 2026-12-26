import os
import re
from datetime import datetime
from typing import Annotated, Any, Literal

from fastapi import APIRouter, BackgroundTasks, Header, HTTPException, Query, Response
from pydantic import BaseModel, Field

from app import community, demo
from app import jongjeongsi as portal
from app import notices as notice_board
from app.api.deps import CatalogDep, OnboardingDep, PlannedDep, StudentDep
from app.api.home import home_view
from app.api.sharing import planned, refresh_shared, roadmap_list, roadmap_row, saved_program_rows, view_of
from app.api.views import planned_program, step_view, student_brief, track2_max
from app.catalog import Catalog, get_catalog
from app.kmooc import KmoocError, kmooc
from app.kmooc import match as match_courses
from app.models import PastActivity, Program, ProgramType, Student
from app.rules import (
    careers,
    draft,
    flow,
    micro_degree,
    plan_edit,
    plan_requirements,
    programs,
    recognition,
    roadmap,
    roadmaps,
)
from app.rules.graduation import check, simulate
from app.sessions import sessions
from app.store import store
from app.withdraw import remove_old_demos, withdraw

router = APIRouter(prefix="/api")


# ---------- 로그인 ----------
LOGIN_FAILED = "아이디 또는 비밀번호가 맞지 않아요. 다시 입력해 주세요."
LOGIN_LOCKED = "로그인에 여러 번 실패했어요. 10분 뒤에 다시 시도해 주세요."


class LoginIn(BaseModel):
    student_no: str
    password: str
    consent: bool = False  # 수집·이용 동의 화면에서 동의한 뒤 다시 보낼 때 True


def portal_login_enabled() -> bool:
    """종정시 계정으로 로그인을 받을지. JONGJEONGSI_LOGIN=on일 때만 받는다."""
    return os.environ.get("JONGJEONGSI_LOGIN", "").lower() in ("1", "on", "true", "yes")


@router.post("/auth/login")
def login(body: LoginIn, catalog: CatalogDep, response: Response) -> dict[str, Any]:
    """학번과 비밀번호로 종정시에 로그인해 본다. 어느 쪽이 틀렸는지는 알려 주지 않는다.

    돌려주는 session을 이후 요청의 X-Student-Id 헤더에 넣는다.
    동의하기 전에는 계정만 확인하고(session 없음), 동의한 뒤에 이수내역을 읽는다.
    읽은 것은 세션에만 두고 비밀번호는 어디에도 남기지 않는다.
    같은 학번으로 잇달아 틀리면 잠시 종정시에 물어보지 않는다 (sessions.MAX_FAILURES).
    """
    response.headers["Cache-Control"] = "no-store"
    student_no = body.student_no.strip()
    if not portal_login_enabled() or not re.fullmatch(r"[0-9A-Za-z]{6,10}", student_no):
        raise HTTPException(status_code=401, detail=LOGIN_FAILED)
    if not sessions.try_login(student_no):
        raise HTTPException(status_code=429, detail=LOGIN_LOCKED)
    try:
        if not (body.consent or store.consented(student_no)):
            portal.authenticate(student_no, body.password)
            sessions.forget_tries(student_no)
            return {"student": None, "consented": False, "state": None, "session": None}
        student = portal.fetch(student_no, body.password, catalog)
    except portal.LoginFailed as error:
        raise HTTPException(status_code=401, detail=LOGIN_FAILED) from error
    except portal.Unsupported as error:
        sessions.forget_tries(student_no)  # 비밀번호는 맞았다
        raise HTTPException(status_code=422, detail="이수내역을 불러오지 못했어요.") from error
    except portal.PortalError as error:
        sessions.undo_try(student_no)  # 비밀번호가 틀린 것이 아니다
        raise HTTPException(
            status_code=502, detail="종정시에 연결하지 못했어요. 잠시 뒤에 다시 시도해 주세요."
        ) from error
    sessions.forget_tries(student_no)
    store.upsert_student(student)
    community.ensure_nickname(student.id)  # 처음 로그인하면 "근엄한 날치" 같은 커뮤니티 닉네임을 지어 준다
    program = store.get_program(student_no)
    if program is not None:
        student = student.model_copy(update={"program": program})
    ob = store.get_onboarding(student)
    if not ob.consent:
        ob.consent = True
        store.save(student, ob)
    return {
        "student": student_brief(student, catalog),
        "consented": True,
        "state": flow.state(ob, catalog),
        "session": sessions.create(student),
    }


class DemoIn(BaseModel):
    persona: demo.Persona


@router.get("/auth/demo")
def demo_available() -> dict[str, bool]:
    """로그인 화면에 데모 버튼을 띄울지."""
    return {"enabled": demo.enabled()}


@router.post("/auth/demo")
def demo_login(body: DemoIn, catalog: CatalogDep, response: Response, background: BackgroundTasks) -> dict[str, Any]:
    """종정시 계정 없이 가상 학생으로 들어온다. DEMO_LOGIN=on일 때만 열린다.

    누를 때마다 새 가상 학생을 만들어서, 여러 사람이 함께 둘러봐도 서로의 화면을 바꾸지 않는다.
    어느 데모든 수집·이용 동의만 한 상태로, 온보딩 처음부터 시작한다. 오래된 데모 학생은 답을 보낸 뒤에 지운다.
    """
    response.headers["Cache-Control"] = "no-store"
    if not demo.enabled():
        raise HTTPException(status_code=404, detail="데모로 둘러보기를 쓸 수 없어요.")
    background.add_task(remove_old_demos)
    student = demo.new_student(body.persona)
    store.upsert_student(student)
    community.ensure_nickname(student.id)
    ob = store.get_onboarding(student)
    ob.consent = True
    store.save(student, ob)
    return {
        "student": student_brief(student, catalog),
        "consented": True,
        "state": flow.state(ob, catalog),
        "session": sessions.create(student),
    }


@router.post("/auth/logout")
def logout(x_student_id: Annotated[str | None, Header()] = None) -> dict[str, bool]:
    """들고 있던 이수내역을 지운다."""
    if x_student_id:
        sessions.drop(x_student_id)
    return {"ok": True}


@router.post("/onboarding/consent")
def consent(student: StudentDep, catalog: CatalogDep) -> dict[str, Any]:
    """성적·이수내역 수집·이용 동의. 동의해야 이수내역을 불러온다."""
    ob = store.get_onboarding(student)
    ob.consent = True
    store.save(student, ob)
    return flow.state(ob, catalog)


@router.get("/me")
def me(student: StudentDep, catalog: CatalogDep) -> dict[str, Any]:
    ob = store.get_onboarding(student)
    return {
        "student": student_brief(student, catalog),
        "consented": ob.consent,
        "state": flow.state(ob, catalog),
        "roadmaps": store.roadmaps(student.id),
    }


@router.post("/me/remove")
def withdraw_me(student: StudentDep) -> dict[str, bool]:
    """탈퇴한다. 학생의 데이터를 모두 지우고 되돌릴 수 없다."""
    withdraw(student.id)
    return {"ok": True}


@router.get("/home")
def home(student: PlannedDep, catalog: CatalogDep) -> dict[str, Any]:
    """홈 화면: 졸업요건 진행 현황과 로드맵 달성률. 온보딩을 마친 뒤에만 볼 수 있다."""
    if not store.get_onboarding(student).completed_at:
        raise HTTPException(status_code=409, detail="온보딩을 먼저 마쳐 주세요.")
    rows, saved = store.programs(), store.saved_programs(student.id)
    points = _points(student, catalog, rows, saved)
    return home_view(student, store.roadmaps(student.id), catalog, points, [p for p in rows if p["id"] in saved])


def _points(student: Student, catalog: Catalog, rows: list[dict[str, Any]], saved: set[int]) -> dict[str, int]:
    """비교과 포인트: 이수한 것, 필요한 것, 남은 것, 담아 둔 프로그램을 마치면 받을 것."""
    common = catalog.rules_for(student.cohort)["common"]
    pending = programs.saved_points(rows, saved, datetime.now(programs.KST), common["points_per_term_cap"])
    return {
        "earned": student.points,
        "required": common["points"],
        "short": max(0, common["points"] - student.points),
        "saved": pending["points"],
        "saved_count": pending["count"],
    }


# ---------- 로드맵 ----------
@router.get("/roadmap")
def roadmap_view(
    student: StudentDep, catalog: CatalogDep, roadmap_id: Annotated[int | None, Query(alias="id")] = None
) -> dict[str, Any]:
    """로드맵 화면. 확정 로드맵이 있으면 학기별 이수·계획을, 없으면 탐색 로드맵의 조합을 준다.

    id를 안 주거나 없는 번호면(지운 로드맵 등) 대표 로드맵을 준다.
    """
    if not store.get_onboarding(student).completed_at:
        raise HTTPException(status_code=409, detail="온보딩을 먼저 마쳐 주세요.")
    row = roadmap_row(student.id, roadmap_id) or roadmap_row(student.id)
    if row is None:
        return {
            "student": student_brief(student, catalog),
            **roadmap.explore_view(store.roadmaps(student.id), catalog),
        }
    # 로드맵을 공개한 학생이면, 로그인한 뒤 처음 열 때 새 이수내역으로 공개 내용을 맞춘다
    refresh_shared(student, catalog)
    mine = planned(student, catalog, row)
    settings = store.share_settings(student.id)
    listed = roadmap_list(student, catalog)
    points = _points(student, catalog, store.programs(), store.saved_programs(student.id))
    return {
        "student": student_brief(mine, catalog),
        "id": row["id"],
        "name": row["name"],
        "main": row["kind"] == "main",
        "shared": bool(settings and settings["public"]),
        "roadmaps": listed,
        "limit": roadmaps.LIMIT,
        "next_name": roadmaps.default_name({r["name"] for r in listed}),
        # 학사모 버튼: 이 로드맵의 계획대로면 졸업요건이 얼마나 채워지는지
        "requirements": plan_requirements.requirements(mine, row["plan"], catalog, points),
        # 고른 MD 과정의 진행 (시안 3g). 고르지 않았으면 None
        "md": micro_degree.view(mine, row["plan"], catalog, row.get("md")),
        **view_of(mine, catalog, row),
    }


def _roadmap(student: Student, roadmap_id: int | None) -> dict[str, Any]:
    """고칠 로드맵. 번호를 안 주면 대표 로드맵이다."""
    row = roadmap_row(student.id, roadmap_id)
    if row is None:
        raise HTTPException(status_code=404, detail="로드맵을 찾지 못했어요.")
    return row


def _save_plan(student: Student, catalog: Catalog, row: dict[str, Any], plan: dict[str, Any]) -> None:
    store.update_roadmap(student.id, {**row, "plan": plan})
    refresh_shared(student, catalog)


# ---------- 로드맵 여러 개 (시안 3c) ----------
class NewRoadmapIn(BaseModel):
    name: str = Field(max_length=40)
    source: Literal["copy", "blank", "senior"]
    from_id: int | None = None  # copy일 때 복사할 내 로드맵. 안 주면 대표
    shared_id: int | None = None  # senior일 때 가져올 선배 로드맵


class RoadmapNameIn(BaseModel):
    name: str = Field(max_length=40)


@router.post("/roadmaps")
def roadmap_create(body: NewRoadmapIn, student: StudentDep, catalog: CatalogDep) -> dict[str, Any]:
    """로드맵을 하나 더 만든다. 지금 로드맵을 복사하거나, 비우거나, 선배 로드맵에서 가져온다."""
    main = _roadmap(student, None)
    rows = store.my_roadmaps(student.id)
    if len(rows) >= roadmaps.LIMIT:
        raise HTTPException(status_code=409, detail=f"로드맵은 {roadmaps.LIMIT}개까지 만들 수 있어요.")
    try:
        name = roadmaps.clean_name(body.name, {r["name"] for r in rows})
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error
    taken = None
    if body.source == "copy":
        data = {**_roadmap(student, body.from_id), "name": name}
    else:
        data = {"name": name, "plan": roadmaps.blank_plan(main["plan"])}
    if body.source == "senior":
        shared = store.shared_roadmap(student.id, body.shared_id) if body.shared_id is not None else None
        if shared is None:
            raise HTTPException(status_code=404, detail="공개하지 않은 로드맵이에요.")
        tracks = [u for u in (shared["track1_id"], shared["track2_id"]) if u]
        program = roadmaps.senior_program(student, tracks, catalog)
        if program:
            data["program"] = program.model_dump(include={"type", "track1", "track2"})
        mine = planned(student, catalog, {**data, "kind": "spare"})
        data["plan"], taken = roadmaps.from_senior(mine, data["plan"], shared["data"], catalog)
    return {"id": store.add_roadmap(student.id, data), "name": name, "taken": taken}


@router.put("/roadmaps/{roadmap_id}")
def roadmap_rename(roadmap_id: int, body: RoadmapNameIn, student: StudentDep) -> dict[str, Any]:
    row = _roadmap(student, roadmap_id)
    others = {r["name"] for r in store.my_roadmaps(student.id) if r["id"] != roadmap_id}
    try:
        name = roadmaps.clean_name(body.name, others)
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error
    store.update_roadmap(student.id, {**row, "name": name})
    return {"id": roadmap_id, "name": name}


@router.put("/roadmaps/{roadmap_id}/main")
def roadmap_set_main(roadmap_id: int, student: StudentDep, catalog: CatalogDep) -> dict[str, Any]:
    """대표 로드맵으로 정한다. 공개 중이면 공개하는 로드맵도 이것으로 바뀐다."""
    row = _roadmap(student, roadmap_id)
    store.set_main_roadmap(student.id, row["id"])
    refresh_shared(student, catalog)
    return {"id": row["id"]}


@router.post("/roadmaps/{roadmap_id}/remove")
def roadmap_remove(roadmap_id: int, student: StudentDep) -> dict[str, Any]:
    if _roadmap(student, roadmap_id)["kind"] == "main":
        raise HTTPException(status_code=409, detail="대표 로드맵은 지울 수 없어요.")
    store.delete_roadmap(student.id, roadmap_id)
    return {"ok": True}


# ---------- 지난 활동 (시안 3a-5) ----------
class PastIn(BaseModel):
    year: int = Field(ge=1, le=8)
    term: int = Field(ge=1, le=2)
    lane: Literal["비교과", "자격증", "교외"]
    name: str = Field(min_length=1, max_length=60)
    activity: str | None = Field(default=None, max_length=10)


class RemovePastIn(BaseModel):
    index: int = Field(ge=0)
    name: str


@router.post("/roadmap/past")
def roadmap_add_past(body: PastIn, student: PlannedDep, catalog: CatalogDep) -> dict[str, Any]:
    """지난 학기에 한 활동을 적는다. 모든 로드맵에 함께 보인다."""

    def add(items: list[PastActivity]) -> list[PastActivity]:
        mine = student.model_copy(update={"past_activities": items})
        return roadmaps.add_past(mine, body.year, body.term, body.lane, body.name, body.activity)

    try:
        store.change_past_activities(student.id, add)
    except ValueError as error:
        raise HTTPException(status_code=409, detail=str(error)) from error
    refresh_shared(student, catalog)
    return {"ok": True}


@router.post("/roadmap/past/remove")
def roadmap_remove_past(body: RemovePastIn, student: PlannedDep, catalog: CatalogDep) -> dict[str, Any]:
    def remove(items: list[PastActivity]) -> list[PastActivity]:
        return roadmaps.remove_past(student.model_copy(update={"past_activities": items}), body.index, body.name)

    try:
        store.change_past_activities(student.id, remove)
    except ValueError as error:
        raise HTTPException(status_code=409, detail=str(error)) from error
    refresh_shared(student, catalog)
    return {"ok": True}


# ---------- 계획 고치기 ----------
class RemoveItemIn(BaseModel):
    year: int
    term: int
    index: int
    name: str
    roadmap_id: int | None = None  # 안 주면 대표 로드맵


@router.post("/roadmap/items/remove")
def roadmap_remove_item(body: RemoveItemIn, student: StudentDep, catalog: CatalogDep) -> dict[str, Any]:
    """계획에서 과목 하나를 뺀다."""
    row = _roadmap(student, body.roadmap_id)
    try:
        plan = roadmap.remove_plan_item(row["plan"], body.year, body.term, body.index, body.name)
    except ValueError as error:
        raise HTTPException(status_code=409, detail=str(error)) from error
    _save_plan(student, catalog, row, plan)
    return {"ok": True}


class RoadmapIn(BaseModel):
    roadmap_id: int | None = None


class TermIn(RoadmapIn):
    year: int = Field(ge=1, le=8)
    term: int = Field(ge=1, le=2)


@router.post("/roadmap/terms")
def roadmap_add_term(student: StudentDep, catalog: CatalogDep, body: RoadmapIn | None = None) -> dict[str, Any]:
    """로드맵 끝에 빈 학기 하나를 더한다 (4학년 2학기 뒤에 더 다닐 학기). 더한 학기를 돌려준다."""
    row = _roadmap(student, body.roadmap_id if body else None)
    mine = planned(student, catalog, row)
    index = sum(1 for y in view_of(mine, catalog, row)["years"] for t in y["terms"])
    try:
        plan = plan_edit.add_term(mine, row["plan"], index)
    except ValueError as error:
        raise HTTPException(status_code=409, detail=str(error)) from error
    _save_plan(student, catalog, row, plan)
    return {"year": index // 2 + 1, "term": index % 2 + 1}


@router.post("/roadmap/terms/remove")
def roadmap_remove_term(body: TermIn, student: StudentDep, catalog: CatalogDep) -> dict[str, Any]:
    """추가한 학기를 담은 것과 함께 지운다. 뒤의 학기는 한 학기씩 당겨진다."""
    row = _roadmap(student, body.roadmap_id)
    try:
        plan = plan_edit.remove_term(row["plan"], body.year, body.term)
    except ValueError as error:
        raise HTTPException(status_code=409, detail=str(error)) from error
    # 담아 둔 비교과는 운영 날짜로 학기에 놓이므로, 지운 학기에 놓인 것은 담기를 풀어야 함께 사라진다
    for saved in saved_program_rows(student.id):
        if roadmap.program_term(student, saved) == (body.year, body.term):
            store.set_program_saved(student.id, saved["id"], False)
    _save_plan(student, catalog, row, plan)
    return {"ok": True}


@router.get("/roadmap/track-change/units")
def roadmap_track_change_units(student: PlannedDep, catalog: CatalogDep) -> dict[str, Any]:
    """트랙 바꿔보기에서 2트랙으로 고를 수 있는 다른 학부의 트랙."""
    if not student.program.track1:
        raise HTTPException(status_code=409, detail="아직 정한 트랙이 없어요.")
    return roadmap.track_change_units(student, catalog)


@router.get("/roadmap/add-options")
def roadmap_add_options(
    student: StudentDep,
    catalog: CatalogDep,
    year: int = Query(ge=1, le=8),
    term: int = Query(ge=1, le=2),
    tab: Literal["course", "program", "certificate", "recognition"] = "course",
    q: str = Query("", max_length=40),
    roadmap_id: int | None = None,
) -> dict[str, Any]:
    """학기에 담을 수 있는 것. tab: course(교과), program(비교과), certificate(자격증), recognition(학점 인정)."""
    row = _roadmap(student, roadmap_id)
    plan, mine = row["plan"], planned(student, catalog, row)
    if tab == "course":
        return plan_edit.course_options(mine, plan, catalog, check(mine, catalog), year, term, q)
    if tab == "recognition":
        out = recognition.options(catalog, plan, year, term)
        return out if kmooc.available else {**out, "online": []}
    if tab == "certificate":
        return plan_edit.certificate_options(plan, catalog, q, mine.past_activities)
    return plan_edit.program_options(store.programs(), plan, store.saved_programs(student.id), q)


@router.get("/roadmap/retry")
def roadmap_retry(
    student: StudentDep,
    catalog: CatalogDep,
    name: str = Query(min_length=1, max_length=60),
    code: str | None = Query(default=None, max_length=20),
    roadmap_id: int | None = None,
) -> dict[str, Any]:
    """지난 학기에 못 들은 과목을 다시 담을 수 있는 학기."""
    row = _roadmap(student, roadmap_id)
    mine = planned(student, catalog, row)
    try:
        return plan_edit.retry_options(mine, row["plan"], catalog, check(mine, catalog), code, name)
    except ValueError as error:
        raise HTTPException(status_code=409, detail=str(error)) from error


class AddItemIn(BaseModel):
    year: int = Field(ge=1, le=8)
    term: int = Field(ge=1, le=2)
    lane: Literal["교과", "비교과", "자격증", "교외"]
    name: str = Field(min_length=1, max_length=60)
    code: str | None = Field(default=None, max_length=20)
    unit_id: str | None = Field(default=None, max_length=80)
    activity: str | None = Field(default=None, max_length=10)
    program_id: int | None = None
    roadmap_id: int | None = None  # 안 주면 대표 로드맵


@router.post("/roadmap/items")
def roadmap_add_item(body: AddItemIn, student: StudentDep, catalog: CatalogDep) -> dict[str, Any]:
    """학기에 과목이나 활동을 담는다. 교과는 편성표에 있는 과목만 담을 수 있다."""
    add_to_roadmap(student, catalog, body)
    return {"ok": True}


def add_to_roadmap(student: Student, catalog: Catalog, body: AddItemIn) -> dict[str, Any]:
    """학기에 항목 하나를 담고, 되돌릴 때 쓸 값을 돌려준다. student는 트랙을 바꾸지 않은 본래의 학생이다.

    수집해 둔 비교과이고 운영 학기가 그 학기면 프로그램 담기로 처리한다 (포인트가 함께 잡힌다): {"program_id"}.
    그 밖에는 계획에 넣는다: {"year", "term", "index", "name"} (빼기에 그대로 쓴다).
    """
    row = _roadmap(student, body.roadmap_id)
    mine = planned(student, catalog, row)
    if body.lane == "비교과" and body.program_id is not None:
        program = store.program(body.program_id)
        if program is None:
            raise HTTPException(status_code=404, detail="없는 프로그램이에요.")
        if roadmap.program_term(student, program) == (body.year, body.term):
            store.set_program_saved(student.id, body.program_id, True)
            refresh_shared(student, catalog)
            return {"program_id": body.program_id}
    try:
        plan = plan_edit.add_item(
            mine,
            row["plan"],
            catalog,
            check(mine, catalog),
            body.year,
            body.term,
            body.lane,
            body.name,
            body.code,
            body.unit_id,
            body.activity,
        )
    except ValueError as error:
        raise HTTPException(status_code=409, detail=str(error)) from error
    _save_plan(student, catalog, row, plan)
    target = next(t for t in plan["terms"] if (t["year"], t["term"]) == (body.year, body.term))
    added = target["items"][-1]
    return {"year": body.year, "term": body.term, "index": len(target["items"]) - 1, "name": added["name"]}


# ---------- 학점 인정 (시안 3f, 3i) ----------
class RecognitionIn(RoadmapIn):
    year: int = Field(ge=1, le=8)
    term: int = Field(ge=1, le=2)
    group: str = Field(max_length=20)
    credits: int = Field(ge=1, le=36)
    program: str = Field(max_length=30)
    index: int | None = Field(default=None, ge=0)  # 담아 둔 항목의 학점을 고칠 때 그 학기 안의 순번


@router.post("/roadmap/recognition")
def roadmap_put_recognition(body: RecognitionIn, student: StudentDep, catalog: CatalogDep) -> dict[str, Any]:
    """학기에 학점 인정 과정을 담는다. index를 주면 담아 둔 항목의 학점을 고친다."""
    row = _roadmap(student, body.roadmap_id)
    try:
        plan, index = recognition.put(
            planned(student, catalog, row),
            row["plan"],
            catalog,
            body.year,
            body.term,
            body.group,
            body.credits,
            body.program,
            body.index,
        )
    except ValueError as error:
        raise HTTPException(status_code=409, detail=str(error)) from error
    _save_plan(student, catalog, row, plan)
    return {"year": body.year, "term": body.term, "index": index}


# ---------- K-MOOC (시안 3i) ----------
KMOOC_FAILED = "강좌를 불러오지 못했어요. 잠시 뒤에 다시 시도해 주세요."
KMOOC_LIMIT = 20
KMOOC_READ = 40  # 한 번에 상세를 읽는 강좌 수. 학점이 나오지 않는 강좌가 많아, 보여줄 만큼 찾을 때까지 읽는다
KMOOC_READ_MAX = 240


class KmoocIn(RoadmapIn):
    year: int = Field(ge=1, le=8)
    term: int = Field(ge=1, le=2)
    course: str = Field(max_length=20)


@router.get("/roadmap/kmooc")
def roadmap_kmooc(
    student: StudentDep,
    catalog: CatalogDep,
    year: int = Query(ge=1, le=8),
    term: int = Query(ge=1, le=2),
    q: str = Query("", max_length=40),
    roadmap_id: int | None = None,
) -> dict[str, Any]:
    """담을 수 있는 K-MOOC 강좌. 찾는 말이 없으면 한성대 강좌를 보여준다."""
    plan = _roadmap(student, roadmap_id)["plan"]
    try:
        courses = kmooc.courses()
    except KmoocError as error:
        raise HTTPException(status_code=502, detail=KMOOC_FAILED) from error
    own = [c for c in courses if recognition.is_own(catalog, c)]
    if q.strip():
        hits = match_courses(courses, q)
        mine = {c["id"] for c in own}
        hits.sort(key=lambda c: c["id"] not in mine)  # 한성대 강좌를 먼저
    else:
        hits = own
    rows: list[dict[str, Any]] = []
    for start in range(0, min(len(hits), KMOOC_READ_MAX), KMOOC_READ):
        read = kmooc.details(hits[start : start + KMOOC_READ])
        rows += recognition.kmooc_options(catalog, plan, year, term, read)
        if len(rows) >= KMOOC_LIMIT:
            break
    return {"courses": rows[:KMOOC_LIMIT]}


@router.post("/roadmap/kmooc")
def roadmap_add_kmooc(body: KmoocIn, student: StudentDep, catalog: CatalogDep) -> dict[str, Any]:
    """학기에 K-MOOC 강좌를 담는다. 학점은 강좌의 시간으로 정해진다."""
    row = _roadmap(student, body.roadmap_id)
    try:
        course = kmooc.find(body.course)
    except KmoocError as error:
        raise HTTPException(status_code=502, detail=KMOOC_FAILED) from error
    if course is None:
        raise HTTPException(status_code=404, detail="없는 강좌예요.")
    try:
        mine = planned(student, catalog, row)
        plan, index = recognition.put_kmooc(mine, row["plan"], catalog, body.year, body.term, course)
    except ValueError as error:
        raise HTTPException(status_code=409, detail=str(error)) from error
    _save_plan(student, catalog, row, plan)
    return {"year": body.year, "term": body.term, "index": index}


# ---------- MD (시안 3g) ----------
class MdIn(RoadmapIn):
    md_id: str | None = Field(default=None, max_length=20)  # 안 주면 고른 MD를 뺀다


class MdItemIn(RoadmapIn):
    name: str = Field(min_length=1, max_length=60)


@router.get("/roadmap/md-options")
def roadmap_md_options(_: StudentDep, catalog: CatalogDep) -> dict[str, Any]:
    """MD 고르기의 목록 (2026학년도 운영 과정)."""
    return {"options": micro_degree.options(catalog)}


@router.put("/roadmap/md")
def roadmap_set_md(body: MdIn, student: StudentDep, catalog: CatalogDep) -> dict[str, Any]:
    """로드맵의 MD를 고르거나 뺀다."""
    row = _roadmap(student, body.roadmap_id)
    if body.md_id is not None and micro_degree.find(catalog, body.md_id) is None:
        raise HTTPException(status_code=404, detail="없는 과정이에요.")
    store.update_roadmap(student.id, {**row, "md": body.md_id})
    return {"md_id": body.md_id}


@router.post("/roadmap/md/items")
def roadmap_add_md_item(body: MdItemIn, student: StudentDep, catalog: CatalogDep) -> dict[str, Any]:
    """MD 과목을 담을 수 있는 가장 가까운 앞으로의 학기에 담는다. 담은 학기를 돌려준다."""
    row = _roadmap(student, body.roadmap_id)
    mine = planned(student, catalog, row)
    try:
        plan, (year, term) = micro_degree.add_course(mine, row["plan"], catalog, check(mine, catalog), body.name)
    except ValueError as error:
        raise HTTPException(status_code=409, detail=str(error)) from error
    _save_plan(student, catalog, row, plan)
    return {"year": year, "term": term}


@router.get("/roadmap/track-change")
def roadmap_track_change(student: PlannedDep, catalog: CatalogDep) -> dict[str, Any]:
    """트랙 바꿔보기의 후보. 실제로 바꾸지는 않는다."""
    if not student.program.track1:
        raise HTTPException(status_code=409, detail="아직 정한 트랙이 없어요.")
    return roadmap.track_change_options(student, catalog)


# ---------- 비교과 프로그램 ----------
@router.get("/programs")
def program_list(student: StudentDep, catalog: CatalogDep, only: str = Query("open", alias="filter")) -> dict[str, Any]:
    """비교과 프로그램 목록. filter: open(신청 가능), closing(마감 임박), saved(담은 것)."""
    if only not in programs.FILTERS:
        raise HTTPException(status_code=422, detail="없는 보기예요.")
    saved = store.saved_programs(student.id)
    rows = store.programs()
    return {
        "points": _points(student, catalog, rows, saved),
        "items": programs.listing(rows, datetime.now(programs.KST), saved, only),
        "updated_at": store.programs_synced_at(),
    }


@router.get("/programs/{program_id}")
def program_detail(program_id: int, student: StudentDep, catalog: CatalogDep) -> dict[str, Any]:
    """비교과 프로그램 한 건. 신청은 스마트자기관리시스템에서 하므로 그쪽 주소를 함께 준다."""
    row = store.program(program_id)
    if row is None:
        raise HTTPException(status_code=404, detail="없는 프로그램이에요.")
    saved = store.saved_programs(student.id)
    placed = roadmap.program_term(student, row)
    return {
        "points": _points(student, catalog, store.programs(), saved),
        "program": programs.detail(row, datetime.now(programs.KST), program_id in saved),
        # 담으면 로드맵의 어느 학기에 들어가는지
        "roadmap_term": {"year": placed[0], "term": placed[1]} if placed else None,
    }


class SavedIn(BaseModel):
    saved: bool


@router.put("/programs/{program_id}/saved")
def save_program(program_id: int, body: SavedIn, student: StudentDep, catalog: CatalogDep) -> dict[str, Any]:
    """프로그램을 담거나 뺀다."""
    if not store.program_exists(program_id):
        raise HTTPException(status_code=404, detail="없는 프로그램이에요.")
    store.set_program_saved(student.id, program_id, body.saved)
    refresh_shared(student, catalog)
    return {"id": program_id, "saved": body.saved}


# ---------- 공지사항 ----------
@router.get("/notices")
def notice_list(_: StudentDep, category: str = "all", q: str = Query("", max_length=50)) -> dict[str, Any]:
    """학교 홈페이지 공지 게시판의 최근 글. 제목을 누르면 학교 홈페이지의 원문으로 간다."""
    if category not in notice_board.CATEGORIES:
        raise HTTPException(status_code=422, detail="없는 분류예요.")
    try:
        items = notice_board.board.items(category, q)
    except notice_board.NoticeError as error:
        raise HTTPException(
            status_code=502, detail="공지사항을 불러오지 못했어요. 잠시 뒤에 다시 시도해 주세요."
        ) from error
    return {
        "categories": [{"id": key, "label": label} for key, (label, _) in notice_board.CATEGORIES.items()],
        "items": items,
    }


# ---------- 온보딩 ----------
@router.get("/onboarding/state")
def onboarding_state(ob: OnboardingDep, catalog: CatalogDep) -> dict[str, Any]:
    return flow.state(ob, catalog)


@router.get("/onboarding/steps/{step}")
def get_step(step: str, student: StudentDep, ob: OnboardingDep, catalog: CatalogDep) -> dict[str, Any]:
    if step not in flow.step_ids(ob):
        raise HTTPException(status_code=404, detail="이 갈래에는 없는 단계예요.")
    return step_view(step, student, ob, catalog)


class ComboIn(BaseModel):
    track1: str
    track2: str


class StepIn(BaseModel):
    way: str | None = None
    single: bool | None = None
    field: str | None = None
    unknown: bool = False
    job: str | None = None
    unit_id: str | None = None
    unit_ids: list[str] = Field(default_factory=list)
    direction: str | None = None
    combos: list[ComboIn] = Field(default_factory=list)


@router.post("/onboarding/steps/{step}")
def submit_step(step: str, body: StepIn, student: StudentDep, ob: OnboardingDep, catalog: CatalogDep) -> dict[str, Any]:
    if ob.completed_at:  # 다른 탭이나 기기에서 이미 마쳤다. 바꾸지 않고 마친 상태를 주면 화면이 홈으로 간다
        return flow.state(ob, catalog)
    if step not in flow.step_ids(ob):
        raise HTTPException(status_code=404, detail="이 갈래에는 없는 단계예요.")
    roadmaps: list[dict[str, Any]] | None = None  # 이 단계에서 온보딩이 끝나면 저장할 로드맵
    if step in ("summary", "analysis"):
        pass
    elif step == "rules":
        if ob.branch == "dept_major":
            if body.single is None:
                raise HTTPException(status_code=422, detail="제2전공을 어떻게 할지 골라 주세요.")
            ob.single = body.single
            if body.single:
                ob.track2_ids = []
        else:
            if body.way not in ("career", "test", "browse"):
                raise HTTPException(status_code=422, detail="찾아볼 방법을 골라 주세요.")
            ob.way = body.way  # type: ignore[assignment]
    elif step == "career":
        if not body.unknown and body.field not in {f["id"] for f in catalog.career_fields}:
            raise HTTPException(status_code=422, detail="하나를 골라 주세요.")
        field = None if body.unknown else body.field
        if (ob.career, ob.career_unknown) != (field, body.unknown):
            ob.career, ob.career_unknown = field, body.unknown
            ob.job, ob.track1, ob.track2_ids = None, None, []  # 앞의 답이 바뀌면 뒤의 답은 다시 고른다
    elif step == "job":
        if body.job not in {j["id"] for j in catalog.career_jobs if j["field"] == ob.career}:
            raise HTTPException(status_code=422, detail="하나를 골라 주세요.")
        if ob.job != body.job:
            ob.job, ob.track1, ob.track2_ids = body.job, None, []
    elif step == "track1":
        if body.unit_id not in catalog.first_track_options(student.admission_unit_id, student.day_night):
            raise HTTPException(status_code=422, detail="1트랙으로 고를 수 없는 트랙이에요.")
        if ob.track1 != body.unit_id:
            ob.track1, ob.track2_ids = body.unit_id, []
    elif step == "direction":
        if body.direction not in ("deepen", "widen", "mix"):
            raise HTTPException(status_code=422, detail="방향을 골라 주세요.")
        ob.direction = body.direction  # type: ignore[assignment]
    elif step == "track2":
        first = planned_first(student, ob)
        ids = list(dict.fromkeys(body.unit_ids))
        allowed = set(catalog.selectable_units()) - {first}
        if not ids or len(ids) > track2_max(ob) or not set(ids) <= allowed:
            raise HTTPException(status_code=422, detail=f"1개 이상 {track2_max(ob)}개 이하로 골라 주세요.")
        ob.track2_ids = ids
        if ob.branch in ("freshman", "undeclared"):
            # 새내기는 여기서 끝난다: 담은 2트랙마다 탐색 로드맵을 만든다.
            student.program = planned_program(student, ob, catalog)
            roadmaps = [explore(first, t2, catalog) for t2 in ids]
    elif step == "browse":
        ids = list(dict.fromkeys(body.unit_ids))
        if (
            not ids
            or len(ids) > 3
            or not set(ids) <= set(catalog.first_track_options(student.admission_unit_id, student.day_night))
        ):
            raise HTTPException(status_code=422, detail="1트랙 후보를 1개 이상 3개 이하로 담아 주세요.")
        ob.browse_ids = ids
    elif step == "combos":
        firsts = set(ob.browse_ids)
        seconds = set(catalog.selectable_units())
        combos = [c for c in body.combos if c.track1 in firsts and c.track2 in seconds and c.track1 != c.track2]
        if not combos or len(combos) != len(body.combos):
            raise HTTPException(status_code=422, detail="조합마다 2트랙을 골라 주세요.")
        ob.track1, ob.track2_ids = combos[0].track1, [combos[0].track2]
        student.program = Program(type="conv1", track1=combos[0].track1, track2=combos[0].track2, status="planned")
        roadmaps = [explore(c.track1, c.track2, catalog) for c in combos]
    elif step == "draft":
        program = planned_program(student, ob, catalog)
        student.program = program
        roadmaps = [{"kind": "main", "plan": draft.plan(student, catalog, program)}]
    else:
        raise HTTPException(status_code=405, detail="이 단계는 전용 API로 답을 보내요.")
    if step not in ob.passed:
        ob.passed.append(step)
    if roadmaps is None:
        store.save(student, ob)
    else:
        store.complete(student, ob, roadmaps)
    return flow.state(ob, catalog)


def explore(track1: str, track2: str, catalog: Catalog) -> dict[str, Any]:
    return {"kind": "explore", "track1": track1, "track2": track2, "outline": draft.outline(track1, track2, catalog)}


def planned_first(student: StudentDep, ob: OnboardingDep) -> str:
    if ob.branch == "dept_major":
        return get_catalog().admission_units[student.admission_unit_id]["unit_ids"][0]
    if not ob.track1:
        raise HTTPException(status_code=409, detail="1트랙을 먼저 골라 주세요.")
    return ob.track1


# ---------- 트랙 상세 (시안 1f-4) ----------
@router.get("/tracks/{unit_id}")
def track_detail(unit_id: str, student: StudentDep, catalog: CatalogDep) -> dict[str, Any]:
    """트랙을 고르기 전에 보는 내용: 교육목표, 졸업 후 진로, 학기별 과목, 졸업 인증, 잘 맞는 2트랙."""
    if unit_id not in catalog.units or not catalog.units[unit_id]["selectable"]:
        raise HTTPException(status_code=404, detail="없는 트랙이에요.")
    return careers.detail(unit_id, catalog, student.cohort)


# ---------- 흥미 탐색 ----------
class AnswerIn(BaseModel):
    no: int
    value: int = Field(ge=0, le=2)


class ChooseIn(BaseModel):
    types: list[str]


@router.post("/onboarding/test/answers")
def answer(body: AnswerIn, student: StudentDep, ob: OnboardingDep, catalog: CatalogDep) -> dict[str, Any]:
    if body.no not in {q["no"] for q in catalog.test["questions"]}:
        raise HTTPException(status_code=422, detail="없는 문항이에요.")
    ob.test.answers[body.no] = body.value
    ob.test.chosen = None
    store.save(student, ob)
    return step_view("test", student, ob, catalog)


@router.post("/onboarding/test/choose")
def choose(body: ChooseIn, student: StudentDep, ob: OnboardingDep, catalog: CatalogDep) -> dict[str, Any]:
    ob.test.chosen = body.types
    view = step_view("test", student, ob, catalog)
    if view["result"]["needs_choice"]:
        ob.test.chosen = None
        raise HTTPException(status_code=422, detail=f"{view['result']['choose_count']}개를 골라 주세요.")
    store.save(student, ob)
    return view


@router.post("/onboarding/test/reset")
def reset_test(student: StudentDep, ob: OnboardingDep, catalog: CatalogDep) -> dict[str, Any]:
    ob.test.answers, ob.test.chosen = {}, None
    store.save(student, ob)
    return step_view("test", student, ob, catalog)


# ---------- 졸업요건 ----------
class SimulateIn(BaseModel):
    type: ProgramType = "conv1"
    track1: str
    track2: str | None = None


@router.post("/graduation/simulate")
def graduation_simulate(body: SimulateIn, student: PlannedDep, catalog: CatalogDep) -> dict[str, Any]:
    """트랙이나 이수 유형을 바꿨을 때의 판정. 실제 기록은 바꾸지 않는다."""
    for uid in (body.track1, body.track2):
        if uid and uid not in catalog.units:
            raise HTTPException(status_code=422, detail="없는 트랙이에요.")
    program = Program(type=body.type, track1=body.track1, track2=body.track2, status="planned")
    return simulate(student, program, catalog)
