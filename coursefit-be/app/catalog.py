"""기준 데이터(data/catalog)를 읽어 조회 함수를 제공한다. 나중에 DB 테이블로 옮길 부분이다."""

import json
import re
from functools import lru_cache
from pathlib import Path
from typing import Any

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
        self.curriculum: dict[str, list[dict]] = _load("curriculum.json")["curriculum"]
        self.careers: dict[str, dict] = _load("careers.json")["careers"]
        self.linked: dict[str, list[dict]] = _load("linked.json")["linked"]
        self.rules: dict[str, Any] = _load("graduation_rules.json")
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
        self._index: dict[str, dict[str, dict]] = {}
        for uid, rows in self.curriculum.items():
            idx: dict[str, dict] = {}
            for r in rows:
                for key in (r["code"], norm(r["name"])):
                    if key and key not in idx:
                        idx[key] = r
            self._index[uid] = idx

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
    def liberal_rule(self, cohort: int) -> dict | None:
        for r in self.rules["liberal"]:
            if r["cohort_from"] <= cohort and (r["cohort_to"] is None or cohort <= r["cohort_to"]):
                return r
        return None


@lru_cache
def get_catalog() -> Catalog:
    return Catalog()
