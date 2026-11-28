from typing import Any

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from app.api.deps import CatalogDep, OnboardingDep, StudentDep
from app.api.views import BRANCH_LABEL, _track2_max, planned_program, step_view, student_brief
from app.catalog import get_catalog
from app.models import Program, ProgramType
from app.rules import draft, flow
from app.rules.graduation import check, simulate
from app.store import store

router = APIRouter(prefix="/api")


# ---------- 로그인 (목데이터) ----------
class LoginIn(BaseModel):
    student_no: str
    consent: bool = False


@router.get("/auth/mock-students")
def mock_students(catalog: CatalogDep) -> list[dict[str, Any]]:
    """시연용 계정 목록. 실제 서비스에는 없는 API다."""
    return [
        {
            "id": s.id,
            "name": s.name,
            "label": BRANCH_LABEL[flow.decide_branch(s, catalog)],
            "admission_unit": catalog.admission_units[s.admission_unit_id]["name"],
            "day_night": s.day_night,
        }
        for s in store.students.values()
    ]


@router.post("/auth/login")
def login(body: LoginIn, catalog: CatalogDep) -> dict[str, Any]:
    student = store.students.get(body.student_no.strip())
    if not student:
        raise HTTPException(status_code=404, detail="목데이터에 없는 학번이에요. 아래 시연용 계정을 써 주세요.")
    if not body.consent:
        raise HTTPException(status_code=400, detail="수집·이용에 동의해야 이수내역을 불러올 수 있어요.")
    ob = store.get_onboarding(student)
    ob.consent = True
    return {"student": student_brief(student, catalog), "state": flow.state(ob, catalog)}


@router.post("/auth/reset")
def reset(student: StudentDep) -> dict[str, bool]:
    """시연용: 이 학생의 온보딩을 처음 상태로 되돌린다."""
    store.reset(student.id)
    return {"ok": True}


@router.get("/me")
def me(student: StudentDep, catalog: CatalogDep) -> dict[str, Any]:
    ob = store.get_onboarding(student)
    return {
        "student": student_brief(student, catalog),
        "state": flow.state(ob, catalog),
        "roadmaps": store.roadmaps.get(student.id, []),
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


class StepIn(BaseModel):
    way: str | None = None
    single: bool | None = None
    fields: list[str] = Field(default_factory=list)
    unknown: bool = False
    unit_id: str | None = None
    unit_ids: list[str] = Field(default_factory=list)


@router.post("/onboarding/steps/{step}")
def submit_step(step: str, body: StepIn, student: StudentDep, ob: OnboardingDep, catalog: CatalogDep) -> dict[str, Any]:
    if step not in flow.step_ids(ob):
        raise HTTPException(status_code=404, detail="이 갈래에는 없는 단계예요.")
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
        if body.unit_id not in catalog.first_track_options(student.admission_unit_id):
            raise HTTPException(status_code=422, detail="1트랙으로 고를 수 없는 트랙이에요.")
        if ob.track1 != body.unit_id:
            ob.track1, ob.track2_ids = body.unit_id, []
    elif step == "track2":
        first = planned_first(student, ob)
        ids = list(dict.fromkeys(body.unit_ids))
        allowed = set(catalog.selectable_units()) - {first}
        if not ids or len(ids) > _track2_max(ob) or not set(ids) <= allowed:
            raise HTTPException(status_code=422, detail=f"1개 이상 {_track2_max(ob)}개 이하로 골라 주세요.")
        ob.track2_ids = ids
    elif step == "picks":
        first = planned_first(student, ob)
        student.program = planned_program(student, ob, catalog)
        store.complete(
            student,
            [
                {
                    "kind": "explore",
                    "track1": first,
                    "track2": t2,
                    "outline": draft.outline(first, t2, catalog),
                }
                for t2 in ob.track2_ids
            ],
        )
    elif step == "draft":
        program = planned_program(student, ob, catalog)
        student.program = program
        store.complete(student, [{"kind": "main", "plan": draft.plan(student, catalog, program)}])
    else:
        raise HTTPException(status_code=405, detail="이 단계는 전용 API로 답을 보내요.")
    if step not in ob.passed:
        ob.passed.append(step)
    return flow.state(ob, catalog)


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
    return step_view("test", student, ob, catalog)


@router.post("/onboarding/test/choose")
def choose(body: ChooseIn, student: StudentDep, ob: OnboardingDep, catalog: CatalogDep) -> dict[str, Any]:
    ob.test.chosen = body.types
    view = step_view("test", student, ob, catalog)
    if view["result"]["needs_choice"]:
        ob.test.chosen = None
        raise HTTPException(status_code=422, detail=f"{view['result']['choose_count']}개를 골라 주세요.")
    return view


@router.post("/onboarding/test/reset")
def reset_test(student: StudentDep, ob: OnboardingDep, catalog: CatalogDep) -> dict[str, Any]:
    ob.test.answers, ob.test.chosen = {}, None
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
