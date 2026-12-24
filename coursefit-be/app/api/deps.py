from typing import Annotated

from fastapi import Depends, Header, HTTPException

from app.api.sharing import planned
from app.catalog import Catalog
from app.models import Onboarding, Student
from app.sessions import sessions
from app.standards import current_catalog
from app.store import store


def snapshot(x_student_id: Annotated[str | None, Header()] = None) -> Student | None:
    """로그인할 때 읽어 세션에 둔 학생. 로그인하지 않았으면 None."""
    return sessions.get(x_student_id) if x_student_id else None


SnapshotDep = Annotated[Student | None, Depends(snapshot)]


def current_student(snapshot: SnapshotDep) -> Student:
    """헤더의 세션 토큰으로 학생을 찾는다. 학번만으로는 들어올 수 없다.

    이름, 이수 과목, 성적은 로그인할 때 종정시에서 읽어 세션에 둔 것이고,
    온보딩에서 정한 이수 유형과 트랙은 DB에서 가져와 합친다.
    """
    program = store.get_program(snapshot.id) if snapshot else None
    if snapshot is None or program is None:
        raise HTTPException(status_code=401, detail="로그인이 필요해요.")
    return snapshot.model_copy(update={"program": program})


def current_onboarding(student: Annotated[Student, Depends(current_student)]) -> Onboarding:
    ob = store.get_onboarding(student)
    if not ob.consent:
        raise HTTPException(status_code=403, detail="수집·이용 동의가 필요해요.")
    return ob


def my_catalog(snapshot: SnapshotDep) -> Catalog:
    """관리자가 적용한 졸업요건, 졸업 인증, 추천 과목까지 얹은 기준 데이터. 편성표는 학생의 학번에 맞춘다."""
    catalog = current_catalog()
    return catalog.for_cohort(snapshot.cohort) if snapshot else catalog


StudentDep = Annotated[Student, Depends(current_student)]
OnboardingDep = Annotated[Onboarding, Depends(current_onboarding)]
CatalogDep = Annotated[Catalog, Depends(my_catalog)]


def planned_student(student: StudentDep, catalog: CatalogDep) -> Student:
    """대표 로드맵에 맞춘 학생. 트랙이 다른 로드맵을 대표로 정했으면 그 트랙으로 판정한다."""
    return planned(student, catalog)


PlannedDep = Annotated[Student, Depends(planned_student)]
