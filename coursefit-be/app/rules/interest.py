"""흥미 탐색 채점과 트랙 추천. 유형과 트랙의 연결표는 학교 자료가 아니라 팀이 만든 임시 기준이다."""

from app.catalog import Catalog
from app.models import InterestTest, Onboarding, Student
from app.rules.graduation import GRADE_POINTS


def test_result(test: InterestTest, catalog: Catalog) -> dict:
    """유형별 합계 상위 2개를 뽑는다. 2위 자리를 가릴 수 없으면 학생이 고르게 한다."""
    types = catalog.test["types"]
    scores = dict.fromkeys(types, 0)
    for q in catalog.test["questions"]:
        scores[q["type"]] += test.answers.get(q["no"], 0)
    ranked = sorted(types, key=lambda t: -scores[t])
    boundary = scores[ranked[1]]
    fixed = [t for t in ranked if scores[t] > boundary]
    candidates = [t for t in ranked if scores[t] == boundary]
    choose = 2 - len(fixed)
    needs_choice = len(candidates) > choose
    picked: list[str] = []
    if needs_choice and test.chosen:
        picked = [t for t in test.chosen if t in candidates][:choose]
        needs_choice = len(picked) < choose
    top = fixed + (picked if picked else ([] if needs_choice else candidates[:choose]))
    describe = lambda t: {"code": t, "label": types[t]["label"], "desc": types[t]["desc"], "score": scores[t]}  # noqa: E731
    return {
        "answered": len(test.answers),
        "total": len(catalog.test["questions"]),
        "scores": scores,
        "top": [describe(t) for t in top],
        "needs_choice": needs_choice,
        "fixed": [describe(t) for t in fixed],
        "candidates": [describe(t) for t in candidates] if len(candidates) > choose else [],
        "choose_count": choose,
    }


def _clean_careers(titles: list[str]) -> list[str]:
    """가이드북 진로 칸은 줄바꿈이 섞여 있다. 직업 이름으로 읽히는 짧은 줄만 쓰고, 부족하면 보여주지 않는다."""
    stripped = [t.lstrip("•·- ").strip() for t in titles]
    clean = [t for t in stripped if 4 <= len(t) <= 16 and not any(ch in t for ch in ",()[]·/•")]
    return clean[:3] if len(clean) >= 2 else []


def _card(catalog: Catalog, unit_id: str, score: float, reasons: list[str]) -> dict:
    titles = catalog.careers.get(unit_id, {}).get("titles", [])
    return {**catalog.unit_brief(unit_id), "score": score, "reasons": reasons, "careers": _clean_careers(titles)}


def by_test(student: Student, ob: Onboarding, catalog: Catalog) -> list[dict]:
    """1트랙 후보를 유형 점수로 줄 세운다. 주 유형이 맞으면 2점, 보조 유형이 맞으면 1점."""
    top = [t["code"] for t in test_result(ob.test, catalog)["top"]]
    labels = catalog.test["types"]
    cards = []
    for uid in catalog.first_track_options(student.admission_unit_id, student.day_night):
        primary, secondary = catalog.unit_interest.get(uid, [None, None])
        score = (2 if primary in top else 0) + (1 if secondary in top else 0)
        hit = [labels[t]["label"] for t in (primary, secondary) if t in top]
        reasons = [f"{', '.join(hit)}과 잘 맞아요"] if hit else []
        cards.append(_card(catalog, uid, score, reasons))
    return sorted(cards, key=lambda c: (-c["score"], c["name"]))


def by_grades(student: Student, catalog: Catalog) -> list[dict]:
    """1학년 이수 과목과 비교과 기록으로 1트랙 후보를 줄 세운다.

    1학년 전공기초는 여러 트랙이 함께 쓰는 경우가 많아 과목만으로는 구분이 약하다. 그래서 비교과 기록을 함께 본다.
    """
    cards = []
    for uid in catalog.first_track_options(student.admission_unit_id, student.day_night):
        score, reasons = 0.0, []
        for c in student.courses:
            hit = catalog.lookup(uid, c.code, c.name)
            if not hit or c.state != "done":
                continue
            weight = 2.0 if hit["category"] == "basic" else 0.5
            score += weight * GRADE_POINTS.get(c.grade or "", 3.0) / 4.5
            if hit["category"] == "basic":
                reasons.append(f"전공기초 {c.name} {c.grade}")
        for a in student.activities:
            if uid in a.related_units:
                score += 1.0
                reasons.append(f"{a.name} · {a.note}" if a.note else a.name)
        if not reasons:
            reasons.append("관련 기록이 아직 없어요")
        cards.append(_card(catalog, uid, round(score, 2), reasons))
    return sorted(cards, key=lambda c: (-c["score"], c["name"]))


def browse(student: Student, catalog: Catalog) -> list[dict]:
    return [
        _card(catalog, uid, 0, []) for uid in catalog.first_track_options(student.admission_unit_id, student.day_night)
    ]


def second_track_groups(track1: str, catalog: Catalog) -> dict:
    """가이드북 연계트랙을 깊게(전공 심화)·넓게(단대 내 융합)·섞기(단대 간 융합)로 묶는다."""
    groups: dict[str, list[dict]] = {"deepen": [], "widen": [], "mix": []}
    verified = False
    for row in catalog.linked.get(track1, []):
        unit = catalog.units.get(row["target"])
        if not unit or not unit["selectable"]:
            continue
        verified = verified or row["verified"]
        groups[row["kind"]].append(
            {
                **catalog.unit_brief(row["target"]),
                "rank": row["rank"],
                "career": row["career"],
            }
        )
    for rows in groups.values():
        rows.sort(key=lambda r: (r["rank"] or 99, r["name"]))
    return {"groups": groups, "verified": verified}
