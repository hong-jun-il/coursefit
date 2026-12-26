"""관리자가 고치는 기준: 학번별 졸업요건, 트랙 졸업 인증, 학년·학기별 추천 과목.

기준의 모양을 정하고, 파일(data/catalog)의 값을 그 모양으로 바꾸고, 판정 엔진이 쓰는 모양으로 되돌리고,
두 값이 어떻게 다른지 적는다. 어디에 저장하고 누가 바꾸는지는 app/standards.py가 맡는다.
"""

import re
from collections.abc import Sequence
from typing import Annotated, Any, Literal

from pydantic import BaseModel, Field, StringConstraints, field_validator

Change = dict[str, str]  # {"name": 바뀐 것, "note": 어떻게 바뀌었는지}
Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]
Detail = Annotated[str, StringConstraints(strip_whitespace=True, max_length=160)]
Credits = Annotated[int, Field(ge=0, le=200)]


# ---------- 학번별 졸업요건 ----------
class LiberalCourse(BaseModel):
    """이름이 정해진 교양필수 과목. 로드맵 초안에 이름으로 들어간다."""

    name: Text
    credits: Annotated[int, Field(ge=1, le=6)]
    bulk: bool = False  # 그해 신입생을 학교가 한꺼번에 수강신청해 주는 과목
    alt: Text | None = None  # 상상력인재학부 학생이 대신 듣는 과목


class Graduation(BaseModel):
    """한 학번 묶음의 졸업요건. 작성하는 동안에는 아직 적지 않은 칸이 비어 있을 수 있다."""

    total: Credits | None = None  # 졸업학점
    conv1: tuple[Credits | None, Credits | None] = (None, None)  # 융합전공Ⅰ: 1트랙, 2트랙
    conv2: tuple[Credits | None, Credits | None] = (None, None)  # 융합전공Ⅱ: 주전공, 부전공
    intensive: Credits | None = None  # 심화전공
    basic: Credits | None = None  # 트랙마다의 전공기초
    required: Credits | None = None  # 트랙마다의 전공필수
    minor_required: Credits | None = None  # 부전공의 전공필수
    liberal_basic: Credits | None = None  # 교양필수
    liberal_selective: Credits | None = None  # 선택필수교양
    liberal_areas: Annotated[int, Field(ge=0, le=5)] | None = None  # 선택필수교양에서 들어야 하는 영역의 수
    liberal_free: Credits | None = None  # 자율. 교양의 합계는 위의 둘과 이것을 더한 것이다
    points: Annotated[int, Field(ge=0, le=5000)] | None = None  # 비교과 포인트
    gpa: Annotated[float, Field(ge=0, le=4.5)] | None = None
    courses: list[LiberalCourse] = Field(default_factory=list, max_length=20)


# (칸, 이력에 적을 이름, 단위)
_FIELDS: list[tuple[str, str, str]] = [
    ("total", "졸업학점", "학점"),
    ("intensive", "심화전공", "학점"),
    ("basic", "전공기초", "학점"),
    ("required", "전공필수", "학점"),
    ("minor_required", "부전공 전공필수", "학점"),
    ("liberal_basic", "교양필수", "학점"),
    ("liberal_selective", "선택필수교양", "학점"),
    ("liberal_areas", "선택필수교양 영역", "개"),
    ("liberal_free", "자율", "학점"),
    ("points", "비교과", "포인트"),
    ("gpa", "평점", ""),
]
_PAIRS: list[tuple[str, str]] = [("conv1", "융합전공Ⅰ"), ("conv2", "융합전공Ⅱ")]


def liberal_total(g: dict[str, Any]) -> int:
    return (g["liberal_basic"] or 0) + (g["liberal_selective"] or 0) + (g["liberal_free"] or 0)


def missing(g: dict[str, Any]) -> list[str]:
    """아직 적지 않은 칸의 이름. 비어 있어야 학생에게 적용할 수 있다."""
    blank = [name for key, name in _PAIRS if None in g[key]]
    return blank + [name for key, name, _ in _FIELDS if g[key] is None]


def graduation_problem(g: dict[str, Any]) -> str | None:
    """적용하면 안 되는 까닭. 없으면 None."""
    blank = missing(g)
    if blank:
        return f"{', '.join(blank)} 칸을 채워 주세요."
    majors = {sum(g["conv1"]), sum(g["conv2"]), g["intensive"]}
    if len(majors) > 1:
        return "융합전공Ⅰ, 융합전공Ⅱ, 심화전공의 전공 학점 합계가 서로 달라요."
    major, minor = g["conv2"]
    if g["basic"] + g["required"] > min(*g["conv1"], major) or g["basic"] + g["minor_required"] > minor:
        return "전공기초와 전공필수를 더한 학점이 트랙의 전공 학점보다 많아요."
    if majors.pop() + liberal_total(g) > g["total"]:
        return "전공과 교양을 더한 학점이 졸업학점보다 많아요."
    if g["courses"] and sum(c["credits"] for c in g["courses"]) != g["liberal_basic"]:
        return "교양필수 과목의 학점 합계가 교양필수 학점과 달라요."
    return None


def graduation_from_file(rules: dict[str, Any]) -> dict[int, dict[str, Any]]:
    """graduation_rules.json의 기준을 시작 학번마다 나눈다."""
    common, types = rules["common"], rules["program_types"]
    out: dict[int, dict[str, Any]] = {}
    for row in rules["liberal"]:
        (first, second), (major, minor), (only,) = (types[t]["parts"] for t in ("conv1", "conv2", "intensive"))
        out[row["cohort_from"]] = Graduation(
            total=common["total_credits"],
            conv1=(first["subtotal"], second["subtotal"]),
            conv2=(major["subtotal"], minor["subtotal"]),
            intensive=only["subtotal"],
            basic=first["basic"],
            required=first["required"],
            minor_required=minor["required"],
            liberal_basic=row["basic"],
            liberal_selective=row["selective"],
            liberal_areas=row["areas"],
            liberal_free=row["total"] - row["basic"] - row["selective"],
            points=common["points"],
            gpa=common["min_gpa"],
            courses=[
                LiberalCourse(
                    name=c["name"],
                    credits=c["credits"],
                    bulk=bool(row.get("bulk_enroll")) and c.get("bulk", False),
                    alt=c.get("undeclared_alt"),
                )
                for c in row.get("basic_courses", [])
            ],
        ).model_dump(mode="json")
    return out


def engine_rules(
    base: dict[str, Any], g: dict[str, Any] | None, slots: Sequence[dict[str, Any]] = ()
) -> dict[str, Any]:
    """판정 엔진이 쓰는 모양의 기준. g가 없으면(기준이 없는 학번) 파일의 공통 값에 교양만 비운다.

    slots는 파일에 적힌 그 학번의 교양필수 자리다. 관리자가 교양필수 과목을 정해 두었으면 그것을 쓴다.
    """
    if g is None:
        return {**base, "liberal": None}
    types = base["program_types"]

    def parts(kind: str, rows: list[tuple[int, int]]) -> list[dict[str, Any]]:
        return [
            {**part, "basic": g["basic"], "required": required, "subtotal": subtotal}
            for part, (required, subtotal) in zip(types[kind]["parts"], rows, strict=True)
        ]

    (a, b), (major, minor), only = g["conv1"], g["conv2"], g["intensive"]
    return {
        **base,
        "common": {
            **base["common"],
            "total_credits": g["total"],
            "points": g["points"],
            "min_gpa": g["gpa"],
        },
        "program_types": {
            "conv1": {
                **types["conv1"],
                "summary": f"트랙 2개 · {a} + {b}학점",
                "short": f"{a} + {b}",
                "parts": parts("conv1", [(g["required"], a), (g["required"], b)]),
            },
            "conv2": {
                **types["conv2"],
                "summary": f"1트랙 {major}학점 + 부전공 {minor}학점",
                "short": f"{major} + {minor}",
                "parts": parts("conv2", [(g["required"], major), (g["minor_required"], minor)]),
            },
            "intensive": {
                **types["intensive"],
                "summary": f"전공 1개 · {only}학점",
                "short": str(only),
                "parts": parts("intensive", [(g["required"], only)]),
            },
        },
        "liberal": {
            "basic": g["liberal_basic"],
            "selective": g["liberal_selective"],
            "areas": g["liberal_areas"],
            "total": liberal_total(g),
            "bulk_enroll": any(c["bulk"] for c in g["courses"]),
            "basic_courses": [
                {"name": c["name"], "credits": c["credits"], "bulk": c["bulk"], "undeclared_alt": c["alt"]}
                for c in g["courses"]
            ],
            "basic_slots": [] if g["courses"] else list(slots),
        },
    }


def _show(value: Any, unit: str) -> str:
    return "비움" if value is None else f"{value:g}{unit}"


def graduation_changes(old: dict[str, Any] | None, new: dict[str, Any]) -> list[Change]:
    if old is None:
        return [{"name": "기준", "note": "추가"}]
    out: list[Change] = []
    for key, name in _PAIRS:
        if list(old[key]) != list(new[key]):
            note = " → ".join(" + ".join(_show(v, "") for v in side[key]) + "학점" for side in (old, new))
            out.append({"name": name, "note": note})
    for key, name, unit in _FIELDS:
        if old[key] != new[key]:
            out.append({"name": name, "note": f"{_show(old[key], unit)} → {_show(new[key], unit)}"})
    before, after = ({c["name"]: c for c in side["courses"]} for side in (old, new))
    out += [{"name": name, "note": "교양필수에 넣음"} for name in after if name not in before]
    out += [{"name": name, "note": "교양필수에서 뺌"} for name in before if name not in after]
    out += [
        {"name": name, "note": "교양필수 과목 수정"} for name in after if before.get(name, after[name]) != after[name]
    ]
    return out


# ---------- 트랙 졸업 인증 ----------
Kind = Literal["certificate", "contest", "capstone", "thesis"]


class CertItem(BaseModel):
    text: Text
    detail: Detail = ""
    kind: Kind | None = None  # 로드맵에 담은 것과 이어 볼 종류 (app/rules/certification.py)
    cohort_from: Annotated[int, Field(ge=2000, le=2100)] | None = None  # 이 학번부터. 비어 있으면 모든 학번


class Certification(BaseModel):
    """필수는 모두 채우고, 선택은 min개 이상 채운다. 몇 개인지 자료에 없으면 min이 비어 있다."""

    required: list[CertItem] = Field(default_factory=list, max_length=12)
    optional: list[CertItem] = Field(default_factory=list, max_length=12)
    min: Annotated[int, Field(ge=0, le=12)] | None = None

    @field_validator("required", "optional")
    @classmethod
    def _once(cls, items: list[CertItem]) -> list[CertItem]:
        if len({i.text for i in items}) != len(items):
            raise ValueError("같은 항목이 두 번 들어 있어요.")
        return items


MARK = "필수"


def certification_problem(c: dict[str, Any]) -> str | None:
    if not c["required"] and not c["optional"]:
        return "항목을 하나 이상 넣어 주세요."
    if c["optional"] and not 1 <= (c["min"] or 0) <= len(c["optional"]):
        return "고를 항목에서 몇 개를 채워야 하는지 정해 주세요."
    if {i["text"] for i in c["required"]} & {i["text"] for i in c["optional"]}:
        return "꼭 할 항목과 고를 항목에 같은 것이 들어 있어요."
    return None


def certification_from_file(entry: dict[str, Any]) -> dict[str, Any]:
    """track_certification.json의 "이름 (설명)" 목록을 필수와 선택으로 나눈다."""
    items = []
    for option in entry["options"]:
        found = re.fullmatch(r"(.+?)\s*\((.+)\)", option["text"])
        text, detail = (found[1], found[2]) if found else (option["text"], "")
        must = detail == MARK
        items.append((must, CertItem(text=text, detail="" if must else detail, kind=option["kind"])))
    if entry["min"] == len(items):
        required, optional = [i for _, i in items], []
    else:
        required, optional = [i for must, i in items if must], [i for must, i in items if not must]
    count = 0 if not optional else None if entry["min"] is None else entry["min"] - len(required)
    return Certification(required=required, optional=optional, min=count).model_dump(mode="json")


def certification_entry(c: dict[str, Any], cohort: int) -> dict[str, Any]:
    """학생 화면이 쓰는 모양: 채울 개수와 항목의 목록. 그 학번에 해당하지 않는 항목은 뺀다."""

    def mine(items: list[dict[str, Any]]) -> list[dict[str, Any]]:
        return [i for i in items if i["cohort_from"] is None or cohort >= i["cohort_from"]]

    required, optional = mine(c["required"]), mine(c["optional"])
    count = None if optional and c["min"] is None else len(required) + min(c["min"] or 0, len(optional))

    def line(item: dict[str, Any], must: bool) -> dict[str, Any]:
        # 필수와 선택이 섞여 있을 때만 어느 것이 필수인지 적는다
        notes = [MARK] if must and optional else []
        notes += [item["detail"]] if item["detail"] else []
        return {"text": item["text"] + (f" ({' · '.join(notes)})" if notes else ""), "kind": item["kind"]}

    return {"min": count, "options": [line(i, True) for i in required] + [line(i, False) for i in optional]}


def certification_changes(old: dict[str, Any] | None, new: dict[str, Any]) -> list[Change]:
    def placed(c: dict[str, Any] | None) -> dict[str, tuple[str, dict[str, Any]]]:
        sides = (("꼭 할 항목", "required"), ("고를 항목", "optional"))
        return {i["text"]: (name, i) for name, key in sides for i in (c or {}).get(key, [])}

    before, after = placed(old), placed(new)
    out: list[Change] = []
    for text, (side, item) in after.items():
        was = before.get(text)
        if was is None:
            out.append({"name": text, "note": f"{side}에 넣음"})
        elif was[0] != side:
            out.append({"name": text, "note": f"{was[0]} → {side}"})
        elif was[1] != item:
            out.append({"name": text, "note": "수정"})
    out += [{"name": text, "note": "뺌"} for text in before if text not in after]
    if new["optional"] and (old or {}).get("min") != new["min"]:
        out.append({"name": "고를 항목", "note": "개수 비움" if new["min"] is None else f"{new['min']}개 이상"})
    return out


# ---------- 학년·학기별 추천 과목 ----------
class PlanItem(BaseModel):
    """관리자가 학년·학기에 놓은 과목. must면 꼭 들어야 하는 과목, 아니면 추천하는 과목이다."""

    code: Annotated[str, StringConstraints(max_length=20)] | None = None
    name: Text
    year: Annotated[int, Field(ge=1, le=4)]
    term: Annotated[int, Field(ge=1, le=2)]
    must: bool = False


def plan_key(item: dict[str, Any]) -> str:
    """같은 과목인지 가리는 값."""
    return item["code"] or re.sub(r"[\sㆍ·・]", "", item["name"])


def plan_changes(old: list[dict[str, Any]], new: list[dict[str, Any]]) -> list[Change]:
    if old == new:
        return []
    if not old or not new:  # 처음 채우거나 모두 비울 때는 과목마다 적지 않는다
        return [{"name": "추천 과목", "note": f"{len(new)}과목 넣음" if new else "모두 뺌"}]

    def at(item: dict[str, Any]) -> str:
        return f"{item['year']}-{item['term']}"

    before, after = ({plan_key(i): i for i in side} for side in (old, new))
    out: list[Change] = []
    for key, item in after.items():
        was = before.get(key)
        if was is None:
            out.append({"name": item["name"], "note": f"{at(item)}에 넣음"})
            continue
        if at(was) != at(item):
            out.append({"name": item["name"], "note": f"{at(was)} → {at(item)}"})
        if was["must"] != item["must"]:
            out.append({"name": item["name"], "note": "추천 → 필수" if item["must"] else "필수 → 추천"})
    out += [{"name": item["name"], "note": "뺌"} for key, item in before.items() if key not in after]
    for term in sorted({at(i) for i in new}):
        # 그 학기에 그대로 있는 과목들의 순서만 비교한다
        stayed = {k for k, i in after.items() if at(i) == term and k in before and at(before[k]) == term}
        if [k for k in before if k in stayed] != [k for k in after if k in stayed]:
            out.append({"name": term, "note": "순서 바꿈"})
    return out
