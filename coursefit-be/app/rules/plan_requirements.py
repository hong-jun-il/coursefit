"""로드맵의 계획대로 들으면 졸업요건이 얼마나 채워지는지 (로드맵 위에 떠 있는 학사모 버튼).

들은 것(이수와 수강 중)과, 앞으로의 학기에 담은 과목을 수강 중인 것처럼 더해 졸업요건을 다시 판정한 값을
나란히 준다. 계획 몫은 두 값의 차이다.

- 트랙 편성표에 있는 과목은 그 트랙의 전기·전필·전선으로 센다 (2트랙으로 담은 과목은 2트랙을 먼저 본다).
- 초안이 자리만 잡아 둔 "교양필수", "선택필수교양", "일반교양"과 교양필수로 담은 과목은 이수구분(category)대로 센다.
- 그 밖의 과목(자유선택 자리, 내 트랙이 아닌 단위의 과목)은 일반선택으로 세어 졸업학점에만 들어간다.
- 선필교의 분야: 들은 분야 수에, 초안이 안 들은 분야를 채우려고 잡아 둔 자리(new_area)마다 한 분야를 더한다.
- 지난 학기와 수강 중인 학기에 담아 둔 것은 이미 들은 것(또는 듣지 못한 것)이라 계획 몫에 넣지 않는다 (rules/settle.py).
- 비교과는 담아 둔 프로그램을 마치면 받을 포인트를 계획 몫으로 쓴다.
- 자유선택 말고는 기준에서 끊는다. 기준을 넘긴 학점은 자유선택 줄에 들어가 있어 두 번 보이지 않게 한다.
"""

from typing import Any, Literal

from app.catalog import Catalog
from app.models import Category, Student, TakenCourse
from app.rules.graduation import check
from app.rules.settle import ahead

LiberalGroup = Literal["basic", "selective", "free"]
# 편성표의 구분을 이수구분으로 (CATEGORY_KO와 같은 표를 타입이 맞게 둔다)
MAJOR: dict[str, Category] = {"basic": "전기", "required": "전필", "elective": "전선"}


def _value(line: dict[str, Any]) -> float:
    return line["earned"] + line["in_progress"]


def _planned_course(item: dict[str, Any], student: Student, catalog: Catalog) -> TakenCourse | None:
    """계획 항목 하나를 판정에 넣을 과목으로 바꾼다. 교과가 아니면 None."""
    if item["lane"] != "교과":
        return None

    def course(category: Category, slot: int | None = None, group: LiberalGroup | None = None) -> TakenCourse:
        return TakenCourse(
            code=item.get("code"),
            name=item["name"],
            credits=item["credits"],
            category=category,
            slot=slot,
            liberal_group=group,
            taken_year=0,
            taken_term=0,
            state="in_progress",
        )

    if item.get("category") == "선필교":
        return course("선필교", group="selective")
    if item.get("category") == "교필":
        return course("교필", group="basic")
    if item.get("category") == "일교":
        return course("일교", group="free")
    program = student.program
    slots = [(1, program.track1), (2, program.track2)]
    if item.get("slot") == 2:
        slots.reverse()
    for slot, unit_id in slots:
        hit = catalog.lookup(unit_id, item.get("code"), item["name"])
        if hit and hit["category"] in MAJOR:
            return course(MAJOR[hit["category"]], slot=slot)
    return course("일선")


def _groups(result: dict[str, Any], catalog: Catalog) -> list[dict[str, Any]]:
    """판정 결과를 막대 묶음으로: 트랙마다 전기·전필·전선, 교양의 교필·선필교·자율, 자유선택."""
    groups: list[dict[str, Any]] = []
    multi = len(result["tracks"]) > 1
    counted = major_required = 0.0
    for tr in result["tracks"]:
        basic, req, sub = tr["basic"], tr["required"], tr["subtotal"]
        basic_value = basic["required"] if tr["basic_shared"] else _value(basic)
        elective_need = sub["required"] - basic["required"] - req["required"]
        groups.append(
            {
                "title": f"{tr['slot']}트랙 {catalog.unit_name(tr['unit_id'])}" if multi else tr["name"],
                "rows": [
                    {"label": "전기", "kind": "전기", "value": basic_value, "required": basic["required"]},
                    {"label": "전필", "kind": "전필", "value": _value(req), "required": req["required"]},
                    {"label": "전선", "kind": "전선", "value": _value(tr["elective"]), "required": elective_need},
                ],
            }
        )
        counted += min(_value(sub), sub["required"])
        major_required += sub["required"]
    lib = result["liberal"]
    if lib:
        basic, sel, total = lib["basic"], lib["selective"], lib["total"]
        rows = [{"label": "교필", "kind": "교양", "value": _value(basic), "required": basic["required"]}]
        if sel["required"]:  # 선택필수교양이 없던 학번(17·18학번)에는 보이지 않는다
            rows.append({"label": "선필교", "kind": "교양", "value": _value(sel), "required": sel["required"]})
        free_need = total["required"] - basic["required"] - sel["required"]
        if free_need > 0:
            # 교필과 선필교 기준을 채우고 남는 교양 학점 (홈의 "자율"과 같다)
            rest = _value(total) - min(_value(basic), basic["required"]) - min(_value(sel), sel["required"])
            rows.append({"label": "자율", "kind": "교양", "value": rest, "required": free_need})
        groups.append({"title": "교양", "rows": rows})
        counted += min(_value(total), total["required"])
        free = result["total"]["required"] - major_required - total["required"]
        if result["tracks"] and free > 0:
            # 전공과 교양 기준을 채우고 남는 학점. 기준보다 더 들은 전공·교양 학점도 여기에 들어간다
            value = _value(result["total"]) - counted
            groups.append(
                {"title": None, "rows": [{"label": "자유선택", "kind": "plain", "value": value, "required": free}]}
            )
    return groups


def _areas(areas: dict[str, Any], plan: dict[str, Any]) -> dict[str, Any]:
    """선필교 분야: 들은 분야 수와, 초안이 안 들은 분야를 채우려고 잡아 둔 선필교 자리(new_area) 수.

    자리마다 아직 안 들은 분야 하나를 채운다고 본다. 과목을 직접 담은 선필교는 분야를 몰라 세지 않는다.
    """
    seats = sum(1 for t in plan["terms"] for item in t["items"] if item.get("new_area"))
    left = max(0, areas["required"] - areas["earned"])
    return {
        "label": "분야",
        "kind": "교양",
        "done": areas["earned"],
        "planned": min(seats, left),
        "required": areas["required"],
        "unit": "개",
    }


def _slots(before: dict[str, Any], after: dict[str, Any]) -> dict[str, Any]:
    """교양필수의 과목 자리: 들은 과목으로 채운 수와, 계획한 과목으로 채울 수."""
    return {
        "label": "교필 과목",
        "kind": "교양",
        "done": before["slots"] - len(before["missing"]),
        "planned": len(before["missing"]) - len(after["missing"]),
        "required": before["slots"],
        "unit": "개",
    }


def with_plan(student: Student, plan: dict[str, Any], catalog: Catalog) -> dict[str, Any]:
    """로드맵대로 모두 들었을 때의 졸업요건 판정. plan은 앞으로 들을 과목만 남긴 계획이다 (settle.ahead).

    담은 선필교는 어느 분야인지 모르므로 과목마다 새 분야 하나를 채운다고 본다.
    그래서 이 판정에서 분야가 모자라면, 어떤 과목으로 듣더라도 모자란다.
    """
    planned = [
        course
        for t in plan["terms"]
        for item in t["items"]
        if (course := _planned_course(item, student, catalog)) is not None
    ]
    for n, course in enumerate(planned):
        if course.category == "선필교":
            course.liberal_area = f"로드맵 {n}"
    return check(student, catalog, courses=student.courses + planned)


def requirements(
    student: Student, plan: dict[str, Any], catalog: Catalog, points: dict[str, int]
) -> list[dict[str, Any]]:
    """막대 묶음. 줄마다 done(들은 것), planned(계획 몫), required(기준)를 준다.
    교양에는 학점 줄 사이에 선필교의 분야 수 줄("분야", 단위 개)과, 과목 자리가 정해진 학번이면
    교양필수 과목 수 줄("교필 과목")이 들어간다.

    student는 이 로드맵의 트랙에 맞춘 학생이다. points는 비교과의 earned, required, saved다.
    """
    plan = ahead(student, plan)  # 이미 들은 과목과 지난 학기에 못 들은 과목은 뺀다
    result = check(student, catalog)
    base = _groups(result, catalog)
    planned_result = with_plan(student, plan, catalog)
    after = _groups(planned_result, catalog)
    out = []
    for before_group, after_group in zip(base, after, strict=True):
        rows = []
        for b, a in zip(before_group["rows"], after_group["rows"], strict=True):
            before, later = max(0.0, b["value"]), max(0.0, a["value"])
            if b["label"] != "자유선택":
                # 기준을 넘긴 학점은 자유선택으로 넘어가 그 줄에 보이므로, 여기서는 기준에서 끊는다
                before, later = min(before, b["required"]), min(later, b["required"])
            rows.append(
                {
                    "label": b["label"],
                    "kind": b["kind"],
                    "done": before,
                    "planned": max(0.0, later - before),
                    "required": b["required"],
                }
            )
        if before_group["title"] == "교양" and result["liberal"] and result["liberal"]["areas"]["required"]:
            rows.insert(2, _areas(result["liberal"]["areas"], plan))
        if before_group["title"] == "교양" and result["liberal"] and result["liberal"]["basic"]["missing"]:
            # 학점을 다 채워도 과목이 빠지면 충족이 아니다. 무엇이 모자란지 보이게 모자랄 때만 적는다
            rows.insert(1, _slots(result["liberal"]["basic"], planned_result["liberal"]["basic"]))
        out.append({"title": before_group["title"], "rows": rows})
    out_points = {
        "label": "비교과",
        "kind": "plain",
        "done": points["earned"],
        "planned": points["saved"],
        "required": points["required"],
        "unit": "P",
    }
    if out and out[-1]["title"] is None:
        out[-1]["rows"].append(out_points)
    else:
        out.append({"title": None, "rows": [out_points]})
    return out
