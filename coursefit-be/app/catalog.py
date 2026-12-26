"""기준 데이터(data/catalog)를 읽어 조회 함수를 제공한다.

졸업요건, 트랙 졸업 인증, 추천 과목은 관리자가 고칠 수 있다. 고친 것은 DB에 있고, 요청을 처리할 때는
app/standards.py가 그것을 얹은 Catalog를 준다. get_catalog는 파일의 값만 있는 Catalog다.
"""

import copy
import json
import re
from functools import lru_cache
from pathlib import Path
from typing import Any

from app.rules import standards

DATA = Path(__file__).resolve().parent.parent / "data"
CATEGORY_KO = {"basic": "전기", "required": "전필", "elective": "전선"}


def norm(name: str) -> str:
    return re.sub(r"[\sㆍ·・]", "", name)


def ipp_only(course: dict[str, Any]) -> bool:
    """IPP(장기현장실습)에 참여할 때 듣는 과목인지. 이름 끝에 (IPP)가 붙는다.

    편성표에는 전공필수로 올라 있어도 IPP에 참여하는 학생에게만 그렇게 인정된다. 그래서 먼저 권하지 않는다.
    """
    return "(IPP)" in course["name"]


def _load(name: str) -> dict[str, Any]:
    return json.loads((DATA / "catalog" / name).read_text())


def _curriculum() -> dict[str, list[dict[str, Any]]]:
    """홈페이지의 편성표에, 비어 있거나 어긋난 곳을 시간표와 가이드북으로 채운 것을 얹는다."""
    rows: dict[str, list[dict[str, Any]]] = _load("curriculum.json")["curriculum"]
    extra = _load("curriculum_extra.json")
    for unit_id, more in extra["add"].items():
        rows.setdefault(unit_id, []).extend(more)
    for unit_id, changed in extra["category"].items():
        for r in rows[unit_id]:
            r["category"] = changed.get(r["name"], r["category"])
    return rows


def first_opens(row: dict[str, Any]) -> int:
    """새 교육과정의 과목이 처음 열리는 해: 그 첫 학번이 그 학년이 되는 해. 교육과정이 바뀐 트랙이 아니면 0."""
    return row["cohort_from"] + row["year"] - 1 if "cohort_from" in row else 0


def _index(rows: list[dict[str, Any]]) -> dict[str, dict[str, Any]]:
    """과목코드와 이름으로 편성표의 과목을 찾는 표. 두 번 올라 있으면 앞의 것을 쓴다."""
    out: dict[str, dict[str, Any]] = {}
    for r in rows:
        for key in (r["code"], norm(r["name"])):
            if key:
                out.setdefault(key, r)
    return out


def _certificates() -> list[dict[str, Any]]:
    """자격증 목록: 국가자격 종목과, 트랙 가이드북에 나오는 그 밖의 자격. 파일이 아직 없으면 빈 목록이다."""
    out: list[dict[str, Any]] = []
    if (DATA / "catalog" / "certificates.json").exists():
        for c in _load("certificates.json")["certificates"]:
            # 원본은 산업기사를 '기사' 계열로 묶어 둔다. 종목명이 산업기사로 끝나면 그렇게 보여준다.
            series = "산업기사" if c["series"] == "기사" and c["name"].endswith("산업기사") else c["series"]
            out.append({"name": c["name"], "label": f"{c['kind']} · {series}"})
    if (DATA / "catalog" / "certificates_extra.json").exists():
        # 가이드북에는 국가·민간 구분이 없는 자격이 많다. 모르는 것은 비워 둔다.
        out += [{"name": c["name"], "label": None} for c in _load("certificates_extra.json")["extra"]]
    return out


class Catalog:
    def __init__(self) -> None:
        raw = _load("units.json")
        self.units: dict[str, dict] = {u["id"]: u for u in raw["units"]}
        self.admission_units: dict[str, dict] = {a["id"]: a for a in raw["admission_units"]}
        self.curriculum: dict[str, list[dict]] = _curriculum()
        self.careers: dict[str, dict] = _load("careers.json")["careers"]
        self.linked: dict[str, list[dict]] = _load("linked.json")["linked"]
        # 모든 학번에 같은 값(학기 최대 학점 등)과, 학번마다의 졸업요건. 학번의 기준은 rules_for로 읽는다
        self.rules: dict[str, Any] = _load("graduation_rules.json")
        self.graduation: dict[int, dict[str, Any]] = standards.graduation_from_file(self.rules)
        self.test: dict[str, Any] = _load("test_questions.json")
        self.career_fields: list[dict] = _load("career_fields.json")["fields"]
        # 하는 일 묶음과 그 일로 이어지는 트랙, 트랙의 교육목표 (시안 1f)
        self.career_jobs: list[dict] = _load("career_jobs.json")["jobs"]
        self.track_goals: dict[str, list[str]] = _load("track_goals.json")["goals"]
        self.certificates: list[dict] = _certificates()
        # 트랙(전공) 역량 인증기준. scripts/build_track_certification.py가 만든다. 없으면 빈 것으로 둔다.
        certification = (
            _load("track_certification.json") if (DATA / "catalog" / "track_certification.json").exists() else {}
        )
        self.track_certification: dict[str, dict] = certification.get("tracks", {})
        # 관리자가 적용한 졸업 인증과 추천 과목. 파일에는 없다 (app/standards.py)
        self.certifications: dict[str, dict[str, Any]] = {}
        self.plans: dict[tuple[str, int], list[dict[str, Any]]] = {}
        by_name = {norm(u["name"]): u["id"] for u in self.units.values()}
        self.unit_interest: dict[str, list[str]] = {
            by_name[norm(name)]: types for name, types in _load("unit_interest.json")["unit_interest"].items()
        }
        # 주간에만, 야간에만 개설된 단위 (학사안내의 주·야 교차 선택 기준)
        day_night = _load("day_night.json")
        self.day_only: set[str] = {by_name[norm(n)] for n in day_night["day_only"]}
        self.night_only: set[str] = {by_name[norm(n)] for n in day_night["night_only"]}
        # 학점 인정 과정·K-MOOC, Micro Degree. 학교 학사제도 안내에서 옮겼다
        self.recognition: dict[str, Any] = _load("credit_recognition.json")
        self.micro_degrees: dict[str, Any] = _load("micro_degrees.json")
        self._index = {uid: _index(rows) for uid, rows in self.curriculum.items()}
        # 학번에 따라 과목이 다른 트랙 (for_cohort)
        self._split = [u for u, rows in self.curriculum.items() if any("cohort_from" in r for r in rows)]

    def job_titles(self, unit_id: str) -> list[str]:
        """트랙의 졸업 후 직업. 그 일의 트랙 목록에서 앞에 있을수록 관련이 크므로, 그런 일의 직업부터 돌려준다.

        가이드북에서 골라 둔 이름이라 줄바꿈이나 설명이 섞여 있지 않다.
        """
        found = [
            (place, row["titles"])
            for job in self.career_jobs
            for place, row in enumerate(job["units"])
            if row["unit_id"] == unit_id
        ]
        return list(dict.fromkeys(title for _, titles in sorted(found, key=lambda f: f[0]) for title in titles))

    # --- 단위 ---
    def unit_name(self, unit_id: str | None) -> str | None:
        return self.units[unit_id]["name"] if unit_id else None

    def unit_brief(self, unit_id: str) -> dict:
        u = self.units[unit_id]
        return {
            "id": u["id"],
            "name": u["name"],
            "type": u["type"],
            "division": u["division"],
            "college": u["college_2027"] or u["college"],
            "restriction": u["restriction"],
            "change_2027": u["change_2027"],
        }

    def _first_track_pool(self, admission_unit_id: str) -> list[str]:
        au = self.admission_units[admission_unit_id]
        if au["kind"] == "undeclared":
            return [u["id"] for u in self.units.values() if u["type"] == "track" and u["admission_unit_id"] is not None]
        return list(au["unit_ids"])

    def first_track_options(self, admission_unit_id: str, day_night: str) -> list[str]:
        """1트랙으로 고를 수 있는 단위. 상상력인재학부는 학교 전체 학부의 트랙에서 고른다.

        반대쪽(주간·야간)에만 개설된 트랙은 뺀다. 그런 트랙은 제2트랙으로만 고를 수 있다.
        """
        hidden = set(self.first_track_hidden(admission_unit_id, day_night))
        return [u for u in self._first_track_pool(admission_unit_id) if u not in hidden]

    def first_track_hidden(self, admission_unit_id: str, day_night: str) -> list[str]:
        """소속 학부의 트랙이지만 반대쪽에만 열려 있어 1트랙 후보에서 빠진 단위."""
        if self.admission_units[admission_unit_id]["kind"] in ("department", "major"):
            return []  # 학과·전공 소속은 제1전공이 정해져 있다
        closed = self.cross_only(day_night)
        return [u for u in self._first_track_pool(admission_unit_id) if u in closed]

    def cross_only(self, day_night: str) -> set[str]:
        """이 학생에게는 반대쪽에만 열려 있어 제2트랙으로만 고를 수 있는 단위."""
        return self.day_only if day_night == "야간" else self.night_only

    def selectable_units(self) -> list[str]:
        return [u["id"] for u in self.units.values() if u["selectable"]]

    # --- 교육과정 ---
    def lookup(self, unit_id: str | None, code: str | None, name: str) -> dict | None:
        """과목이 그 단위의 편성표에 있으면 편성 정보를 돌려준다. 코드가 없으면 이름으로 찾는다."""
        if not unit_id:
            return None
        idx = self._index.get(unit_id, {})
        return (idx.get(code) if code else None) or idx.get(norm(name))

    def for_cohort(self, cohort: int) -> "Catalog":
        """그 학번의 편성표만 담은 사본. 나머지 자료는 함께 쓴다.

        교육과정이 바뀐 트랙은 과목에 cohort_from(그 학번부터)이나 cohort_to(그 학번까지)가 있다. 같은 과목이
        옛 교육과정에서는 전공필수, 새 교육과정에서는 전공선택일 수 있어 학번을 가려야 한다.
        """
        out = copy.copy(self)
        out.curriculum, out._index = dict(self.curriculum), dict(self._index)
        for unit_id in self._split:
            mine = [
                r
                for r in self.curriculum[unit_id]
                if r.get("cohort_from", cohort) <= cohort <= r.get("cohort_to", cohort)
            ]
            out.curriculum[unit_id], out._index[unit_id] = mine, _index(mine)
        return out

    def unit_courses(self, unit_id: str) -> list[dict]:
        """편성표에서 같은 과목이 두 학기에 올라 있으면 첫 번째만 남긴다."""
        seen, out = set(), []
        for r in sorted(self.curriculum.get(unit_id, []), key=lambda r: (r["year"] or 9, r["semester"] or 9)):
            key = r["code"] or norm(r["name"])
            if key not in seen:
                seen.add(key)
                out.append(r)
        return out

    def find_course(self, name: str, prefer: list[str]) -> tuple[str, dict] | None:
        """이름이 같은 과목을 편성표 전체에서 찾는다. prefer의 단위를 먼저 본다. 없으면 None."""
        key = norm(name)
        for unit_id in [*prefer, *(u for u in self.curriculum if u not in prefer)]:
            hit = self._index.get(unit_id, {}).get(key)
            if hit:
                return unit_id, hit
        return None

    # --- 찾기 ---
    def search_courses(self, query: str, prefer: list[str], limit: int) -> list[tuple[str, dict]]:
        """편성표 전체에서 과목명이나 과목코드로 찾는다. prefer의 단위에 있는 과목을 먼저 돌려준다.

        교양 과목은 편성표 자료에 없어서 찾지 못한다.
        """
        q = norm(query).lower()
        if not q:
            return []
        seen: set[str] = set()
        out: list[tuple[str, dict]] = []
        for unit_id in [*prefer, *(u for u in self.curriculum if u not in prefer)]:
            for r in self.curriculum.get(unit_id, []):
                key = r["code"] or norm(r["name"])
                if key in seen:
                    continue
                if q in norm(r["name"]).lower() or (r["code"] or "").lower().startswith(q):
                    seen.add(key)
                    out.append((unit_id, r))
                    if len(out) >= limit:
                        return out
        return out

    def search_certificates(self, query: str, limit: int) -> list[dict]:
        """자격증을 이름으로 찾는다. 이름이 검색어로 시작하는 것을 먼저 돌려준다."""
        q = norm(query).lower()
        if not q:
            return []
        hits = [c for c in self.certificates if q in norm(c["name"]).lower()]
        hits.sort(key=lambda c: (not norm(c["name"]).lower().startswith(q), len(c["name"])))
        return hits[:limit]

    # --- 졸업 기준 ---
    def standard_for(self, cohort: int) -> dict[str, Any] | None:
        """그 학번의 졸업요건: 시작 학번이 그 학번보다 늦지 않은 것 가운데 가장 늦은 것. 없으면 None."""
        started = [first for first in self.graduation if first <= cohort]
        return self.graduation[max(started)] if started else None

    def rules_for(self, cohort: int) -> dict[str, Any]:
        """그 학번을 판정할 때 쓰는 기준. 교양 기준을 모르는 학번은 liberal이 None이다."""
        rows = (r for r in self.rules["liberal"] if r["cohort_from"] <= cohort <= (r["cohort_to"] or cohort))
        slots: list[dict[str, Any]] = next((r.get("basic_slots", []) for r in rows), [])
        return standards.engine_rules(self.rules, self.standard_for(cohort), slots)

    def liberal_rule(self, cohort: int) -> dict[str, Any] | None:
        rule: dict[str, Any] | None = self.rules_for(cohort)["liberal"]
        return rule

    def certification_rule(self, unit_id: str, cohort: int) -> dict[str, Any]:
        """트랙 졸업 인증에서 채울 개수(모르면 None)와 항목의 목록."""
        changed = self.certifications.get(unit_id)
        if changed is not None:
            return standards.certification_entry(changed, cohort)
        return self.track_certification.get(unit_id) or {"min": None, "options": []}

    def plan_for(self, unit_id: str, cohort: int) -> dict[str, dict[str, Any]]:
        """관리자가 그 학번에 추천한 과목. 키는 과목코드(없으면 이름)이고, rank는 관리자가 놓은 순서다."""
        items = self.plans.get((unit_id, cohort), [])
        return {standards.plan_key(item): {**item, "rank": rank} for rank, item in enumerate(items)}

    def with_standards(
        self,
        graduation: dict[int, dict[str, Any]],
        certifications: dict[str, dict[str, Any]],
        plans: dict[tuple[str, int], list[dict[str, Any]]],
    ) -> "Catalog":
        """관리자가 적용한 기준을 얹은 사본. 나머지 자료는 함께 쓴다."""
        out = copy.copy(self)
        out.graduation, out.certifications, out.plans = graduation, certifications, plans
        return out


@lru_cache
def get_catalog() -> Catalog:
    return Catalog()
