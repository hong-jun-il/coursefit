import hashlib
import hmac
from typing import Any

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from app.api.deps import CatalogDep, OnboardingDep, StudentDep
from app.api.home import home_view
from app.api.views import _track2_max, planned_program, step_view, student_brief
from app.catalog import Catalog, get_catalog
from app.models import Program, ProgramType
from app.rules import draft, flow
from app.rules.graduation import check, simulate
from app.store import store

router = APIRouter(prefix="/api")


# ---------- 로그인 ----------
class LoginIn(BaseModel):
    student_no: str
    password: str


@router.post("/auth/login")
def login(body: LoginIn, catalog: CatalogDep) -> dict[str, Any]:
    """아이디(학번)와 비밀번호를 확인한다. 어느 쪽이 틀렸는지는 알려 주지 않는다."""
    student_no = body.student_no.strip()
    student = store.get_student(student_no)
    digest = hashlib.sha256(f"{student_no}:{body.password}".encode()).hexdigest()
    if not student or not student.password_hash or not hmac.compare_digest(student.password_hash, digest):
        raise HTTPException(status_code=401, detail="아이디 또는 비밀번호가 맞지 않아요. 다시 입력해 주세요.")
    ob = store.get_onboarding(student)
    return {"student": student_brief(student, catalog), "consented": ob.consent, "state": flow.state(ob, catalog)}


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
        "state": flow.state(ob, catalog),
        "roadmaps": store.roadmaps(student.id),
    }


@router.get("/home")
def home(student: StudentDep, catalog: CatalogDep) -> dict[str, Any]:
    """홈 화면: 졸업요건 진행 현황과 로드맵 달성률. 온보딩을 마친 뒤에만 볼 수 있다."""
    if not store.get_onboarding(student).completed_at:
        raise HTTPException(status_code=409, detail="온보딩을 먼저 마쳐 주세요.")
    return home_view(student, store.roadmaps(student.id), catalog)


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
    fields: list[str] = Field(default_factory=list)
    unknown: bool = False
    unit_id: str | None = None
    unit_ids: list[str] = Field(default_factory=list)
    direction: str | None = None
    combos: list[ComboIn] = Field(default_factory=list)


@router.post("/onboarding/steps/{step}")
def submit_step(step: str, body: StepIn, student: StudentDep, ob: OnboardingDep, catalog: CatalogDep) -> dict[str, Any]:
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
            if body.way not in ("test", "browse"):
                raise HTTPException(status_code=422, detail="찾아볼 방법을 골라 주세요.")
            ob.way = body.way  # type: ignore[assignment]
    elif step == "interest":
        valid = {f["id"] for f in catalog.career_fields}
        ob.interest_fields = [f for f in body.fields if f in valid]
        ob.interest_unknown = body.unknown
        if not ob.interest_fields and not ob.interest_unknown:
            raise HTTPException(status_code=422, detail="하나 이상 골라 주세요.")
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
        if not ids or len(ids) > _track2_max(ob) or not set(ids) <= allowed:
            raise HTTPException(status_code=422, detail=f"1개 이상 {_track2_max(ob)}개 이하로 골라 주세요.")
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


@router.get("/graduation/check")
def graduation_check(student: StudentDep, catalog: CatalogDep) -> dict[str, Any]:
    return check(student, catalog)


@router.post("/graduation/simulate")
def graduation_simulate(body: SimulateIn, student: StudentDep, catalog: CatalogDep) -> dict[str, Any]:
    """트랙이나 이수 유형을 바꿨을 때의 판정. 실제 기록은 바꾸지 않는다."""
    for uid in (body.track1, body.track2):
        if uid and uid not in catalog.units:
            raise HTTPException(status_code=422, detail="없는 트랙이에요.")
    program = Program(type=body.type, track1=body.track1, track2=body.track2, status="planned")
    return simulate(student, program, catalog)


@router.get("/catalog/units")
def units(catalog: CatalogDep) -> list[dict[str, Any]]:
    return [catalog.unit_brief(u) for u in catalog.selectable_units()]
