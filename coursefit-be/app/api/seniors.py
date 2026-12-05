"""선배 로드맵 화면 (시안 4b 랭킹, 4c 상세, 4e 저장함, 4f 공개 설정).

다른 학생에게는 학번을 보내지 않는다. 로드맵은 공개용 번호(shared_roadmap.id)로만 가리킨다.
"""

from datetime import UTC, datetime
from typing import Any, Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from app.api.deps import CatalogDep, StudentDep
from app.api.routes import AddItemIn, add_to_roadmap
from app.api.sharing import my_view, refresh_shared
from app.catalog import Catalog
from app.models import Student
from app.rules import seniors
from app.store import store

router = APIRouter(prefix="/api/seniors")
RANKING_LIMIT = 20


def _tracks(row: dict[str, Any], catalog: Catalog) -> list[str]:
    return [name for name in (catalog.unit_name(row["track1_id"]), catalog.unit_name(row["track2_id"])) if name]


def _card(row: dict[str, Any], catalog: Catalog) -> dict[str, Any]:
    """로드맵 하나의 머리말: 누구인지, 배지, 진로, 트랙."""
    head = seniors.card(row["cohort"], row["outcome"], row["career"], row["show"], row["year"], row["term"])
    return {"id": row["id"], **head, "tracks": _tracks(row, catalog)}


def _me(student: Student) -> dict[str, Any]:
    """랭킹 범위를 가를 때 쓰는 내 소속과 트랙."""
    return {
        "admission_unit_id": student.admission_unit_id,
        "track1_id": student.program.track1,
        "track2_id": student.program.track2,
    }


@router.get("/ranking")
def ranking(
    student: StudentDep, catalog: CatalogDep, scope: Literal["all", "division", "combo"] = "division"
) -> dict[str, Any]:
    """4b 이번 주 많이 저장한 로드맵. 내 로드맵은 목록에서 빼고, 아래 줄에 내 조합 순위로 보여준다."""
    now = datetime.now(UTC)
    rows = store.shared_roadmaps()
    saves = store.roadmap_saves()
    me = _me(student)
    have = seniors.holdings(student, my_view(student, catalog))
    by_id = {r["id"]: r for r in rows}
    scoped = [r for r in rows if seniors.in_scope(r, me, scope)]
    items = []
    for entry in seniors.ranking(scoped, saves, now):
        row = by_id[entry["id"]]
        if row["student_id"] == student.id:
            continue
        items.append(
            {
                **entry,
                **_card(row, catalog),
                "mine": seniors.same_combo(row, me),
                "activities": seniors.activities(row["data"]),
                "similarity": seniors.similarity(row["data"], have),
            }
        )
    own = next((r for r in rows if r["student_id"] == student.id), None)
    combo_rank = None
    if own is not None:
        combo = [r for r in rows if seniors.same_combo(r, me)]
        combo_rank = next((e["rank"] for e in seniors.ranking(combo, saves, now) if e["id"] == own["id"]), None)
    return {
        "week": seniors.week_label(seniors.week_start(now)),
        "scope": scope,
        "items": [{**item, "rank": i + 1} for i, item in enumerate(items[:RANKING_LIMIT])],
        "me": {"public": own is not None, "combo_rank": combo_rank},
    }


@router.get("/saved")
def saved(student: StudentDep, catalog: CatalogDep) -> dict[str, Any]:
    """4e 저장함: 내가 저장한 로드맵, 최근 저장한 순. 선배가 공개를 끄면 여기서도 빠진다."""
    have = seniors.holdings(student, my_view(student, catalog))
    items = []
    for shared_id, at in store.saved_roadmaps(student.id):
        row = store.shared_roadmap(shared_id)
        if row is None:
            continue
        items.append(
            {
                **_card(row, catalog),
                "missing": seniors.missing_count(row["data"], have),
                "saved_at": at.astimezone(seniors.KST).date().isoformat(),
            }
        )
    return {"items": items}


class Career(BaseModel):
    company: str | None = Field(default=None, max_length=30)
    role: str | None = Field(default=None, max_length=30)
    industry: str | None = Field(default=None, max_length=30)
    school: str | None = Field(default=None, max_length=30)
    major: str | None = Field(default=None, max_length=30)
    note: str | None = Field(default=None, max_length=20)


class Show(BaseModel):
    outcome: bool = True
    company: bool = True
    role: bool = True
    grades: bool = False


class ShareIn(BaseModel):
    public: bool
    outcome: Literal["재학 중", "취업", "진학", "기타"]
    career: Career
    show: Show


def _settings_view(student: Student, catalog: Catalog) -> dict[str, Any]:
    settings = store.share_settings(student.id)
    return {
        "public": bool(settings and settings["public"]),
        "outcome": settings["outcome"] if settings else "재학 중",
        "career": {**Career().model_dump(), **(settings["career"] if settings else {})},
        "show": {**seniors.DEFAULT_SHOW, **(settings["show"] if settings else {})},
        # 미리보기를 그릴 값
        "cohort": student.cohort,
        "year": student.year,
        "term": student.term,
        "tracks": _tracks(_me(student), catalog),
    }


@router.get("/me")
def my_settings(student: StudentDep, catalog: CatalogDep) -> dict[str, Any]:
    """4f 내 로드맵 공개 설정."""
    return _settings_view(student, catalog)


@router.put("/me")
def put_my_settings(body: ShareIn, student: StudentDep, catalog: CatalogDep) -> dict[str, Any]:
    """공개 설정을 저장한다. 공개를 켜면 지금 로드맵으로 공개 내용을 만든다."""
    career = seniors.clean_career(body.outcome, body.career.model_dump())
    store.put_share_settings(student.id, body.public, body.outcome, career, body.show.model_dump())
    refresh_shared(student, catalog)
    return _settings_view(student, catalog)


def _public(shared_id: int) -> dict[str, Any]:
    row = store.shared_roadmap(shared_id)
    if row is None:
        raise HTTPException(status_code=404, detail="공개하지 않은 로드맵이에요.")
    return row


@router.get("/{shared_id}")
def detail(shared_id: int, student: StudentDep, catalog: CatalogDep) -> dict[str, Any]:
    """4c 선배 로드맵 상세: 학기별 항목과 내게 있는지, 좋아요·저장."""
    row = _public(shared_id)
    view = my_view(student, catalog)
    have = seniors.holdings(student, view)
    tracks = [u for u in (student.program.track1, student.program.track2) if u]

    def takeable(item: dict[str, Any]) -> bool:
        """확정 로드맵이 있어야 담는다. 과목은 내 트랙이나 선배 트랙의 편성표에 있어야 한다 (교양은 없다)."""
        if view is None:
            return False
        if item["lane"] != "교과":
            return True
        units = [*tracks, item.get("unit_id")]
        return any(catalog.lookup(u, item.get("code"), item["name"]) for u in units)

    return {
        **_card(row, catalog),
        "mine": row["student_id"] == student.id,
        **seniors.compare(row["data"], have, (student.year, student.term), takeable),
        **store.roadmap_marks(student.id, shared_id),
    }


class MarkIn(BaseModel):
    on: bool


@router.put("/{shared_id}/{kind}")
def mark(shared_id: int, kind: Literal["saved", "liked"], body: MarkIn, student: StudentDep) -> dict[str, Any]:
    """저장하거나(saved) 좋아요를 누른다(liked). 내 로드맵에는 누를 수 없다."""
    row = _public(shared_id)
    if row["student_id"] == student.id:
        raise HTTPException(status_code=409, detail="내 로드맵이에요.")
    store.set_roadmap_mark(kind, student.id, shared_id, body.on)
    return store.roadmap_marks(student.id, shared_id)


class TakeIn(BaseModel):
    year: int = Field(ge=1, le=8)
    term: int = Field(ge=1, le=2)
    index: int = Field(ge=0)


@router.post("/{shared_id}/take")
def take(shared_id: int, body: TakeIn, student: StudentDep, catalog: CatalogDep) -> dict[str, Any]:
    """선배 로드맵의 항목 하나를 내 로드맵에 담는다.

    선배가 한 학기와 같은 내 학기에 넣고, 지난 학기면 가까운 학기로 옮긴다.

    돌려주는 undo로 되돌린다: program_id가 있으면 비교과 담기를 빼고, 아니면 계획에서 그 항목을 뺀다.
    """
    row = _public(shared_id)
    item = seniors.item_at(row["data"], body.year, body.term, body.index)
    if item is None:
        raise HTTPException(status_code=404, detail="그 항목을 찾지 못했어요. 화면을 새로 고쳐 주세요.")
    year, term = seniors.take_term(student, body.year, body.term, item["lane"])
    undo = add_to_roadmap(
        student,
        catalog,
        AddItemIn(
            year=year,
            term=term,
            lane=item["lane"],
            name=item["name"],
            code=item.get("code"),
            unit_id=item.get("unit_id"),
            activity=item.get("activity") or ("기타" if item["lane"] == "교외" else None),
            program_id=item.get("program_id"),
        ),
    )
    return {"year": year, "term": term, "undo": undo}
