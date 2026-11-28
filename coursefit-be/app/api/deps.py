from typing import Annotated

from fastapi import Depends, Header, HTTPException

from app.catalog import Catalog, get_catalog
from app.models import Onboarding, Student
from app.store import store


def current_student(x_student_id: Annotated[str | None, Header()] = None) -> Student:
    """임시 인증: 학번을 헤더로 받는다. 실제 인증을 붙일 때 이 함수만 바꾼다."""
    student = store.get_student(x_student_id) if x_student_id else None
    if student is None:
        raise HTTPException(status_code=401, detail="로그인이 필요해요.")
    return student


def current_onboarding(student: Annotated[Student, Depends(current_student)]) -> Onboarding:
    ob = store.get_onboarding(student)
    if not ob.consent:
        raise HTTPException(status_code=403, detail="수집·이용 동의가 필요해요.")
    return ob


StudentDep = Annotated[Student, Depends(current_student)]
OnboardingDep = Annotated[Onboarding, Depends(current_onboarding)]
CatalogDep = Annotated[Catalog, Depends(get_catalog)]
