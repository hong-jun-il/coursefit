"""홈 졸업요건의 남은 학점: 합계가 차도 필수나 분야가 모자라면 충족이 아니다 (api/home.py)."""

from typing import Any

import pytest

from app.api.home import home_view
from app.catalog import get_catalog
from app.models import Student, TakenCourse
from app.rules import draft
from tests.students import load

catalog = get_catalog()
AREAS = ("사회과학", "인문학", "자연과학", "예술")


def taken(name: str, credits: float, category: str, slot: int | None = None, **more: Any) -> TakenCourse:
    base = {"code": None, "grade": "A0", "taken_year": 2025, "taken_term": 1}
    return TakenCourse(name=name, credits=credits, category=category, slot=slot, **base, **more)  # type: ignore[arg-type]


def filled(required: int = 15, elective: int = 21, areas: tuple[str, ...] = AREAS, **other: int) -> Student:
    """130학점을 채운 24학번. 전공필수, 선택필수 분야처럼 안에서 나뉘는 것만 바꿔 본다."""
    liberal = {"basic": 13, "free": 3, "general": 21, **other}
    courses = [
        *(taken(f"기초 {slot}", 3, "전기", slot) for slot in (1, 2)),
        taken("필수 1", required, "전필", 1),
        taken("선택 1", elective, "전선", 1),
        taken("필수 2", 15, "전필", 2),
        taken("선택 2", 21, "전선", 2),
        taken("교양필수", liberal["basic"], "교필", liberal_group="basic"),
        *(taken(a, 15 / len(areas), "선필교", liberal_group="selective", liberal_area=a) for a in areas),
        taken("자율교양", liberal["free"], "일교", liberal_group="free"),
        taken("일반선택", liberal["general"], "일선"),
    ]
    return load()["2471002"].model_copy(update={"courses": courses})


def home(student: Student, plan: dict[str, Any] | None = None) -> dict[str, Any]:
    roadmaps = [{"kind": "main", "plan": plan}] if plan else []
    return home_view(student, roadmaps, catalog, {"earned": 0, "required": 800, "saved": 0}, [])


def left(view: dict[str, Any]) -> tuple[float, list[float]]:
    """교과 전체와 묶음(1트랙, 2트랙, 교양, 자유선택)마다 남은 학점."""
    return view["requirements"]["credits"]["left"], [row["left"] for row in view["breakdown"]]


def without(plan: dict[str, Any], category: str, keep: int = 0) -> dict[str, Any]:
    """로드맵에서 그 구분의 과목을 keep개만 남기고 뺀다."""
    kept = 0
    terms = []
    for t in plan["terms"]:
        items = []
        for item in t["items"]:
            if item.get("category") == category:
                kept += 1
                if kept > keep:
                    continue
            items.append(item)
        terms.append({**t, "items": items})
    return {**plan, "terms": terms}


def test_모두_채우면_남은_학점이_없다():
    assert left(home(filled())) == (0, [0, 0, 0, 0])


@pytest.mark.parametrize(
    ("student", "expected"),
    [
        # 전공선택을 많이 들어 트랙 39학점은 찼지만 전공필수가 6학점 모자란다
        (filled(required=9, elective=27), (6, [6, 0, 0, 0])),
        # 교양필수가 5학점 모자란다
        (filled(basic=8, free=8), (5, [0, 0, 5, 0])),
        # 선택필수 15학점을 한 분야에서만 들어 세 분야가 남았다 (분야마다 2학점으로 본다)
        (filled(areas=AREAS[:1]), (6, [0, 0, 6, 0])),
        # 모자란 전공필수를 들으면 넘친 학점이 자유선택도 채우므로, 전체로는 두 번 세지 않는다
        (filled(required=9, elective=27, general=15), (6, [6, 0, 0, 6])),
    ],
)
def test_합계가_차도_안에서_모자란_만큼_남는다(student, expected):
    view = home(student)
    assert all(r["earned"] >= r["required"] for r in view["breakdown"][:3])
    assert left(view) == expected


def test_분야가_모자라면_몇_분야인지_보여준다():
    def labels(student: Student) -> dict[str, tuple[float, float, bool]]:
        row = home(student)["breakdown"][2]
        return {p["label"]: (p["earned"], p["required"], p["met"]) for p in row["parts"]}

    assert labels(filled(areas=AREAS[:1]))["분야"] == (1, 4, False)
    assert "분야" not in labels(filled())  # 다 채웠으면 적지 않는다


def test_로드맵에_필수가_없으면_합계가_차도_알린다():
    student = filled(required=9, elective=27)
    plan = draft.plan(student, catalog)
    view = home(student, plan)
    assert view["alert"] is None and all(r["covered"] for r in view["breakdown"])
    # 전공필수 두 과목 가운데 하나만 남긴다
    view = home(student, without(plan, "전필", keep=1))
    assert [r["covered"] for r in view["breakdown"]] == [False, True, True, True]
    assert view["alert"]["title"] == "1트랙 3학점이 로드맵에 없어요"


def test_로드맵에_담은_선택필수가_모자란_분야보다_적을_때만_알린다():
    student = filled(areas=AREAS[:1])
    plan = draft.plan(student, catalog)
    assert home(student, plan)["alert"] is None
    # 직접 담은 선택필수는 어느 분야인지 모른다. 모자란 분야를 채울 수 있으면 알리지 않는다
    for t in plan["terms"]:
        for item in t["items"]:
            item.pop("new_area", None)
    assert home(student, plan)["alert"] is None
    assert home(student, without(plan, "선필교", keep=1))["alert"]["title"] == "교양 4학점이 로드맵에 없어요"
