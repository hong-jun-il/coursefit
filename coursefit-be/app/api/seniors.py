"""선배 로드맵 화면 (시안 4a 이번 학기, 4b 랭킹, 4c 상세, 4e 저장함, 4f 공개 설정).

다른 학생에게는 학번을 보내지 않는다. 로드맵은 공개용 번호(shared_roadmap.id)로만 가리킨다.
"""

from collections.abc import Callable
from typing import Annotated, Any, Literal

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field

from app import chat
from app.api.deps import CatalogDep, PlannedDep, StudentDep
from app.api.routes import AddItemIn, add_to_roadmap
from app.api.sharing import my_view, planned, refresh_shared, roadmap_list
from app.catalog import Catalog
from app.models import Student
from app.rules import seniors
from app.rules.progress import term_index
from app.store import store

router = APIRouter(prefix="/api/seniors")
RANKING_LIMIT = 20


def _tracks(row: dict[str, Any], catalog: Catalog) -> list[str]:
    return [name for name in (catalog.unit_name(row["track1_id"]), catalog.unit_name(row["track2_id"])) if name]


def card_view(row: dict[str, Any], catalog: Catalog) -> dict[str, Any]:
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
    student: PlannedDep, catalog: CatalogDep, scope: Literal["all", "division", "combo"] = "division"
) -> dict[str, Any]:
    """4b 많이 저장한 로드맵. 내 로드맵도 제 순위에 나온다(own)."""
    rows = store.shared_roadmaps(student.id)
    saves = store.roadmap_saves(student.id)
    me = _me(student)
    by_id = {r["id"]: r for r in rows}
    mine_saved = {shared_id for shared_id, _ in store.saved_roadmaps(student.id)}
    scoped = [r for r in rows if seniors.in_scope(r, me, scope)]
    items = []
    for entry in seniors.ranking(scoped, saves):
        row = by_id[entry["id"]]
        items.append(
            {
                **entry,
                **card_view(row, catalog),
                "own": row["student_id"] == student.id,
                "mine": seniors.same_combo(row, me),
                "activities": seniors.activities(row["data"]),
                "saved": row["id"] in mine_saved,
                "published_at": row["published_at"].astimezone(seniors.KST).date().isoformat(),
            }
        )
    # 아무도 저장하지 않았으면 순위를 매길 수 없다. 최근에 공개한 순으로 보여준다 (시안 4b-3)
    ranked = any(item["saves"] for item in items)
    if not ranked:
        items.sort(key=lambda item: by_id[item["id"]]["published_at"], reverse=True)
    return {
        "scope": scope,
        "ranked": ranked,
        "items": [{**item, "rank": i + 1} for i, item in enumerate(items[:RANKING_LIMIT])],
    }


def _takeable(student: Student, catalog: Catalog, view: dict[str, Any] | None) -> Callable[[dict[str, Any]], bool]:
    """선배 항목을 내 로드맵에 담을 수 있는지 보는 함수."""
    tracks = [u for u in (student.program.track1, student.program.track2) if u]

    def takeable(item: dict[str, Any]) -> bool:
        """확정 로드맵이 있어야 담는다. 과목은 내 트랙이나 선배 트랙의 편성표에 있어야 한다 (교양은 없다)."""
        if view is None:
            return False
        if item["lane"] != "교과":
            return True
        units = [*tracks, item.get("unit_id")]
        return any(catalog.lookup(u, item.get("code"), item["name"]) for u in units)

    return takeable


@router.get("/term")
def this_term(
    student: PlannedDep,
    catalog: CatalogDep,
    group: Literal["combo", "track1"] = "combo",
    year: Annotated[int | None, Query(ge=1, le=8)] = None,
    term: Annotated[int | None, Query(ge=1, le=2)] = None,
) -> dict[str, Any]:
    """4a 이번 학기 비교: 같은 조합(또는 같은 1트랙) 선배들이 그 학기에 많이 한 것. 학기를 안 주면 지금 내 학기다."""
    me = _me(student)
    others = [r for r in store.shared_roadmaps(student.id) if r["student_id"] != student.id]
    combo = [r for r in others if seniors.same_combo(r, me)]
    track1 = [r for r in others if me["track1_id"] and r["track1_id"] == me["track1_id"]]
    rows = combo if group == "combo" else track1
    current = term_index(student.year, student.term)
    index = term_index(year, term) if year and term else current
    window = seniors.term_window(current, index)
    view = my_view(student, catalog)
    have = seniors.holdings(student, view)
    return {
        "group": group,
        "tracks": _tracks(me, catalog)[: 1 if group == "track1" else 2],
        "count": len(rows),
        # 같은 조합 선배가 없을 때 대신 볼 수 있는 같은 1트랙 선배의 수
        "track1_count": len(track1),
        # 취업·진학 결과를 공개한 선배의 수
        "answered": sum(r["outcome"] != "재학 중" and r["show"].get("outcome", True) for r in rows),
        "terms": [{"year": i // 2 + 1, "term": i % 2 + 1} for i in window],
        "year": index // 2 + 1,
        "term": index % 2 + 1,
        **seniors.this_term(rows, index, have, _takeable(student, catalog, view)),
    }


@router.get("/careers")
def careers(
    student: PlannedDep, catalog: CatalogDep, group: Literal["combo", "track1", "track2"] = "combo"
) -> dict[str, Any]:
    """4d 취업현황: 같은 조합(또는 같은 트랙) 선배들이 졸업하고 어디로 갔는지. 공개한 로드맵에서만 센다."""
    me = _me(student)
    others = [r for r in store.shared_roadmaps(student.id) if r["student_id"] != student.id]
    combo = [r for r in others if seniors.same_combo(r, me)]
    unit = me[f"{group}_id"] if group != "combo" else None
    rows = combo if group == "combo" else [r for r in others if unit and unit in (r["track1_id"], r["track2_id"])]
    return {
        "group": group,
        "tracks": _tracks(me, catalog),
        "count": len(rows),
        **seniors.careers(rows),
    }


@router.get("/saved")
def saved(student: PlannedDep, catalog: CatalogDep) -> dict[str, Any]:
    """4e 저장함: 내가 저장한 로드맵, 최근 저장한 순. 선배가 공개를 끄면 여기서도 빠진다."""
    view = my_view(student, catalog)
    have = seniors.holdings(student, view)
    takeable = _takeable(student, catalog, view)
    items = []
    for shared_id, at in store.saved_roadmaps(student.id):
        row = store.shared_roadmap(student.id, shared_id)
        if row is None:
            continue
        items.append(
            {
                **card_view(row, catalog),
                "takeable": seniors.takeable_count(row["data"], have, takeable),
                "saved_at": at.astimezone(seniors.KST).date().isoformat(),
            }
        )
    return {"items": items}


class Pick(BaseModel):
    lane: Literal["교과", "비교과", "자격증", "교외"]
    name: str = Field(max_length=100)
    year: int = Field(ge=1, le=8)
    term: int = Field(ge=1, le=2)


class Career(BaseModel):
    company: str | None = Field(default=None, max_length=20)
    role: str | None = Field(default=None, max_length=20)
    links: list[str] = Field(default_factory=list, max_length=seniors.LINKS_MAX)
    school: str | None = Field(default=None, max_length=20)
    major: str | None = Field(default=None, max_length=20)
    note: str | None = Field(default=None, max_length=20)
    word: str | None = Field(default=None, max_length=seniors.WORD_MAX)
    picks: list[Pick] = Field(default_factory=list, max_length=seniors.PICKS_MAX)


class Show(BaseModel):
    grades: bool = False
    chat: bool = False  # 후배 채팅 받기


class ShareIn(BaseModel):
    public: bool
    outcome: Literal["재학 중", "취업", "진학", "기타"]
    career: Career
    show: Show


def _candidates(student: Student, catalog: Catalog) -> list[dict[str, Any]]:
    """한마디에서 추천으로 고를 수 있는 것: 대표 로드맵에서 지금 학기까지 한 과목과 활동."""
    view = my_view(student, catalog)
    if view is None:
        return []
    data = seniors.snapshot(view, planned(student, catalog).program, grades=False)
    return seniors.pick_candidates(data, student.year, student.term)


def _settings_view(student: Student, catalog: Catalog) -> dict[str, Any]:
    settings = store.share_settings(student.id)
    outcome, career = seniors.editable_settings(settings)
    show = settings["show"] if settings else {}
    public = bool(settings and settings["public"])
    return {
        "public": public,
        "outcome": outcome,
        "career": {**Career().model_dump(), **{k: v for k, v in career.items() if k in Career.model_fields}},
        "show": {
            "grades": bool(show.get("grades")),
            # 처음 공개할 때는 켜진 채로 보여준다. 채팅이 생기기 전에 공개한 학생은 스스로 켤 때까지 꺼져 있다
            "chat": bool(show.get("chat", not public)),
        },
        # 공개할 수 있는 내 로드맵. 공개되는 것은 늘 대표 로드맵이다
        "roadmaps": roadmap_list(student, catalog),
        # 미리보기를 그릴 값
        "cohort": student.cohort,
        "year": student.year,
        "term": student.term,
        "tracks": _tracks(_me(planned(student, catalog)), catalog),
        "candidates": _candidates(student, catalog),
    }


@router.get("/me")
def my_settings(student: StudentDep, catalog: CatalogDep) -> dict[str, Any]:
    """4f 내 로드맵 공개."""
    return _settings_view(student, catalog)


@router.put("/me")
def put_my_settings(body: ShareIn, student: StudentDep, catalog: CatalogDep) -> dict[str, Any]:
    """공개 설정을 저장한다. 공개를 켜면 지금 대표 로드맵으로 공개 내용을 만든다."""
    if any(link.strip() and seniors.clean_link(link) is None for link in body.career.links):
        raise HTTPException(status_code=422, detail="링크 주소를 확인해 주세요.")
    career = seniors.clean_career(body.outcome, body.career.model_dump(), _candidates(student, catalog))
    missing = seniors.missing_field(body.outcome, career) if body.public else None
    if missing:
        raise HTTPException(status_code=422, detail=f"{missing}{'를' if missing == '직무' else '을'} 적어 주세요.")
    store.put_share_settings(student.id, body.public, body.outcome, career, body.show.model_dump())
    refresh_shared(student, catalog)
    return _settings_view(student, catalog)


def _public(shared_id: int, student: Student) -> dict[str, Any]:
    row = store.shared_roadmap(student.id, shared_id)
    if row is None:
        raise HTTPException(status_code=404, detail="공개하지 않은 로드맵이에요.")
    return row


@router.get("/{shared_id}")
def detail(shared_id: int, student: PlannedDep, catalog: CatalogDep) -> dict[str, Any]:
    """4c 선배 로드맵 상세: 학기별 항목과 내게 있는지, 저장."""
    row = _public(shared_id, student)
    view = my_view(student, catalog)
    have = seniors.holdings(student, view)
    takeable = _takeable(student, catalog, view)
    return {
        **card_view(row, catalog),
        "mine": row["student_id"] == student.id,
        "chat": chat.can_start(row, student.id),
        "me": {"year": student.year, "term": student.term},
        **seniors.compare(row["data"], have, (student.year, student.term), takeable),
        **store.save_status(student.id, shared_id),
    }


class SaveIn(BaseModel):
    on: bool


@router.put("/{shared_id}/saved")
def save(shared_id: int, body: SaveIn, student: StudentDep) -> dict[str, Any]:
    """저장하거나 저장을 취소한다. 내 로드맵은 저장할 수 없다."""
    row = _public(shared_id, student)
    if row["student_id"] == student.id:
        raise HTTPException(status_code=409, detail="내 로드맵이에요.")
    store.set_roadmap_saved(student.id, shared_id, body.on)
    return store.save_status(student.id, shared_id)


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
    row = _public(shared_id, student)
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
