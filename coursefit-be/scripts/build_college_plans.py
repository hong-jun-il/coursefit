"""트랙(전공)마다 학년·학기별 추천 과목을 만들어 data/catalog/college_plans.json에 둔다.

    uv run python scripts/build_college_plans.py <seed 폴더 경로>

관리자가 "교육과정"에 놓는 것과 같은 모양이고, app/seed_standards.py가 이것을 DB에 넣는다.
과목은 편성표(curriculum.json과 curriculum_extra.json)에 있는 것만 쓴다. 편성표가 없으면 만들지 않는다.

- 전공기초와 전공필수는 모두 필수로 넣는다. IPP 과목은 IPP에 참여하는 학생만 들으므로 뺀다.
- 전공선택은 그 전공에서 들어야 하는 학점(트랙 39, 학과와 전공 78)이 찰 때까지 추천으로 넣는다. 고르는 순서:
  1. 학교 자료를 읽고 직접 정한 과목 (PICKS). 까닭을 옆에 적었다
  2. 트랙가이드북의 필수 교과목 (track_guide.json)
  3. 학교 홈페이지의 교과목 로드맵(roadmaps.json)에 있는 과목. 수준은 핵심, 심화와 기초, 활용 순으로 본다
  4. 그 트랙에 분반이 많이 열린 과목. 여러 트랙이 같이 듣는 과목이면 트랙 수로 나눈다
  5. 로드맵의 역량 영역 가운데 덜 고른 영역의 과목, 덜 찬 학기의 과목
- 최근 두 학기에 그 트랙 과목으로 열리지 않은 전공선택은 넣지 않고, 다른 학기에만 열렸으면 그 학기에 놓는다
  (DB의 강의를 본다). 아직 그 학년이 없는 새 학과와 새 교육과정의 과목은 열리지 않았어도 넣는다.
- 먼저 들을 과목(Ⅱ면 Ⅰ, FIRST에 적은 것)이 앞 학기에 있을 때만 넣는다.
- 트랙은 1학년을 마치며 고르므로 1학년 전공선택을 뒤로 미루고, 2학년에도 열리는 전공필수는 2학년에 놓는다.
"""

import json
import re
import sys
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.catalog import get_catalog, ipp_only, norm  # noqa: E402
from app.rules.standards import plan_key  # noqa: E402
from app.store import store  # noqa: E402

OUT = Path(__file__).resolve().parent.parent / "data" / "catalog" / "college_plans.json"
# 2027학번의 새 교육과정은 아직 자료가 없어 넣지 않는다
COHORTS = [2021, 2022, 2023, 2024, 2025, 2026]
LEVEL = {"핵심": 2.0, "심화": 1.5, "기초": 1.5, "활용": 1.0}
IN_PICKS, IN_GUIDE, IN_ROADMAP, MANY, NEW_AREA = 100.0, 10.0, 4.0, 2.0, 1.0
FIRST_YEAR, FIELDWORK = -3.0, -4.0
FULL_TERM = {False: 9, True: 18}  # 한 학기에 놓는 전공 학점의 상한: 트랙, 학과와 전공
Slots = dict[str, Counter[tuple[int, int]]]  # 과목마다, 열린 (학년, 학기)와 분반 수

# 로드맵 그림의 이름 → 편성표의 이름. 과목 이름이 바뀌었거나 그림에 다르게 적힌 것이다
ALIAS = {
    "영어 데이터 분석 캡스톤디자인": "영어 대화 분석 캡스톤디자인",
    "한국어교육자료의 종합설계": "한국어교육자료 종합설계",
    "할리우드영화와 미국문화연구": "세미나: 할리우드영화와 미국문화연구",
    "서양 고전 일기": "서양 고전 읽기",
    "동양미술사1": "동양미술사: 동시대 시각미술 읽기 1",
    "동양미술사2": "동양미술사: 동시대 시각미술 읽기 2",
    "한국미술사": "한국미술사: AI 기반 시각문화 기획",
    "회화워크샵Ⅰ": "회화워크샵",
    "산업빅데이터와 기업경제전략": "산업빅데이터활용 기업경제전략",
    "버추얼콘텐츠 크리에이션": "AI패션콘텐츠 크리에이션",
    "패션리더십": "AI시대 패션리더십",
    "한복의복구성": "한국의복구성",
    "인터렉티브 미디어": "인터랙티브 미디어",
    "3D MAX": "AI 기반 공간렌더링",
    "기초공간디자인": "AI 공간디자인기초",
    "게임 드로잉기법연구3": "게임 드로잉기법연구1",
    "게임 드로잉기법연구": "게임 드로잉기법연구1",
    "게임페인팅기법연구2": "AI게임페인팅기법연구2",
    "운영채제": "운영체제",
    "데이터통신 및 네트워크": "데이터통신 및 컴퓨터네트워크",
    "임베디드시스템실험": "임베디드시스템",
    "지능형 IoT 시스템": "지능형 IoT 통신시스템",
}

# 먼저 들을 과목. Ⅰ과 Ⅱ처럼 이름으로 알 수 있는 것은 before가 찾는다
FIRST = {
    # 컴퓨터공학부 교육과정 그림의 화살표
    "알고리즘": "자료구조",
    "설계패턴": "소프트웨어공학",
    "시스템프로그래밍": "운영체제",
    # 과목 이름으로 본 것
    "데이터베이스응용": "데이터베이스",
    "암호학 고급": "암호학의 기초",
    "암호프로그래밍 고급": "암호프로그래밍 기초",
    "고급회계": "중급회계",
    "어패럴패턴디자인": "의복구성",
}

# 점수로 고르면 어색해서 직접 정한 전공선택
PICKS: dict[str, list[str]] = {
    # 컴퓨터공학부 네 트랙은 전공선택이 거의 같고 로드맵의 수준도 비슷해 점수로는 갈리지 않는다.
    # 학부 교육과정 그림의 화살표(객체지향언어1→2, 자료구조→알고리즘)를 따르고, 트랙의 전공필수에 쓰이는 것을 골랐다
    # https://www.hansung.ac.kr/sites/CSE/images/sub/교육과정-컴퓨터공학부-2025-2.png
    # 안드로이드 앞에 자바(객체지향언어2)가 있어야 하고, 앱은 운영체제 위에서 돌며 데이터를 저장한다
    "모바일소프트웨어트랙": ["자료구조", "객체지향언어1", "객체지향언어2", "알고리즘", "운영체제", "데이터베이스"],
    # 웹 서버와 프레임워크는 자바(객체지향언어2)와 데이터베이스를 쓰고, 캡스톤디자인 앞에 소프트웨어공학을 둔다
    "웹공학트랙": ["자료구조", "객체지향언어1", "객체지향언어2", "데이터통신", "데이터베이스", "소프트웨어공학"],
    # 데이터마이닝과 인공지능의 바탕은 확률및통계와 선형대수이고, 데이터베이스설계 앞에 데이터베이스가 있어야 한다
    "빅데이터트랙": ["자료구조", "객체지향언어1", "확률및통계", "알고리즘", "선형대수", "데이터베이스"],
    # 가상현실과 영상처리의 바탕은 선형대수와 컴퓨터그래픽스다
    "디지털콘텐츠ㆍ가상현실트랙": ["자료구조", "객체지향언어1", "객체지향언어2", "선형대수", "컴퓨터그래픽스"],
    # 전자기학과 제어공학은 로드맵의 핵심이고, 회로이론은 Ⅱ와 실험까지 이어 듣는다
    "전자트랙": ["전자기학", "회로이론 Ⅱ", "전기전자회로실험", "제어공학"],
    # 알고리즘은 로드맵의 핵심이고, 시각지능 학습 앞에 컴퓨터비전이 있어야 한다
    "AI응용학과": ["알고리즘 및 실습", "컴퓨터비전"],
    # 앞의 셋은 3학년 2학기의 전자제어유닛 실습과 4학년의 이동로봇과ROS에 쓰이고, 종합설계는 졸업하려면 들어야 한다
    "미래모빌리티학과": [
        *["모빌리티 프로그래밍 실습", "임베디드시스템 및 운영체제", "센서처리와 모터제어"],
        "모빌리티 종합설계 프로젝트",
    ],
    # 25학번부터의 교육과정에 있는 전공선택을 앞 학기부터 골랐다. 24학번까지는 이 가운데 있는 것만 쓰인다
    "기계시스템디자인트랙": ["공업수학", "기계설계", "기계제작법", "응용기계설계", "CAE설계해석", "기계실험 및 측정"],
    "AI로봇융합트랙": [
        *["로봇선형대수", "기구학", "자동제어", "진동학", "AI수치해석응용", "AI로봇비전시스템"],
        "컴퓨터기반계측 및 제어",  # 24학번까지의 과목
    ],
    # 회화과의 두 전공은 로드맵에 있는 전공선택만으로 78학점이 차지 않는다. 디자인대학과 같이 듣는
    # 드로잉과 CAD, AI 그래픽스 스튜디오보다 회화과의 이론과 실기를 먼저 넣고, Ⅰ과 Ⅱ가 이어지게 했다
    "동양화전공": [
        *["기초드로잉", "회화워크샵", "서양미술사1", "서양미술사2", "현대미술사"],
        *["회화연구Ⅰ", "회화연구2", "미술현장 종합설계", "창작연구Ⅰ"],
    ],
    "서양화전공": [
        *["기초필묵", "동양미술사: 동시대 시각미술 읽기 1", "동양미술사: 동시대 시각미술 읽기 2"],
        *["한국미술사: AI 기반 시각문화 기획", "진채기법Ⅰ", "진채기법Ⅱ", "진채형상1", "수묵조형실습"],
    ],
    # 전공필수인 서지정보의 이해와 짝이 되는, 자료를 정리하는 과목이다
    "지식정보문화트랙": ["분류의 이해"],
    # 마케팅 전공필수가 넷이라 마케팅원론이 먼저 있어야 한다. 가이드북에 있는 마케팅프리인턴십은
    # 분반이 하나이고 편성표와 시간표에는 전공선택이라, 모두에게 권하지 않는다
    "기업경영트랙": ["조직행동론", "마케팅원론", "서비스운영관리", "거시조직론"],
    "패션마케팅트랙": ["패션브랜드와커뮤니케이션"],
    # 전공필수인 패션스타일링과 패션 미디어 콘텐츠에 쓰인다
    "패션크리에이티브디렉션트랙": ["패션 포토"],
    "인테리어디자인트랙": ["가구디자인"],
    # 캐릭터와 화면을 다루는 과목을 영상디자인과 모바일인터페이스보다 먼저 넣는다
    "게임그래픽디자인트랙": ["캐릭터 개발 프로세스", "인터랙티브 미디어"],
    # 최근에 열린 전공선택이 적다. 화면과 기기를 다루는 과목을 먼저 넣는다
    "UX/UI디자인트랙": ["IOT인터페이스디자인"],
}


def plain(name: str | None) -> str:
    """자료마다 다르게 적은 이름을 맞춘다: Ⅱ와 II와 2, 띄어쓰기, 가운뎃점, 괄호, 뒤에 붙은 캡스톤디자인과 종합설계."""
    text = re.sub(r"\(.*?\)", "", unicodedata.normalize("NFKC", name or "")).lower().strip()
    text = re.sub(r"(?<![a-z])(iii|ii|i)$", lambda m: str(len(m[0])), text)
    text = re.sub(r"[\s·・ㆍ〮:,./&\-_\"']", "", text)
    return re.sub(r"(.{5,})(캡스톤디자인|종합설계)$", r"\1", text)


SAME = {plain(a): plain(b) for a, b in ALIAS.items()}
EARLIER = {plain(a): plain(b) for a, b in FIRST.items()}


def known(name: str | None) -> str:
    """편성표에서 찾을 때 쓰는 이름."""
    return SAME.get(plain(name), plain(name))


def before(name: str) -> str | None:
    """이 과목보다 먼저 들어야 하는 과목 (Ⅱ면 Ⅰ)."""
    key = known(name)
    if key in EARLIER:
        return EARLIER[key]
    match = re.fullmatch(r"(.+)([23])", key)
    return known(f"{match[1]}{int(match[2]) - 1}") if match else None


def recent() -> tuple[dict[str, Slots], Counter[str]]:
    """가장 최근 1학기와 2학기에 트랙마다 열린 과목과, 과목마다 함께 듣는 트랙의 수."""
    slots: dict[str, Slots] = defaultdict(lambda: defaultdict(Counter))
    units: dict[str, set[str]] = defaultdict(set)
    halves: set[int] = set()
    for term in store.lecture_terms():
        half = int(term.split("-")[1])
        if half in halves:
            continue
        halves.add(half)
        for row in store.lectures(term):
            for unit in row["units"] if not row["closed"] else []:
                if unit["unit_id"]:
                    for key in {row["code"], norm(row["name"])}:
                        slots[unit["unit_id"]][key][unit["grade"], half] += 1
                        units[key].add(unit["unit_id"])
    if halves != {1, 2}:
        sys.exit("두 학기의 강의가 DB에 있어야 한다 (scripts/import_lectures.py)")
    return slots, Counter({key: len(found) for key, found in units.items()})


def listed(unit_id: str, cohort: int, slots: Slots, shared: Counter[str], whole: bool) -> list[dict[str, Any]]:
    """그 학번의 편성표를 실제로 열린 학기에 맞춘 것. 열리지 않은 전공선택은 뺀다."""
    listing = [r for r in get_catalog().for_cohort(cohort).unit_courses(unit_id) if not ipp_only(r)]

    def opened(r: dict[str, Any]) -> Counter[tuple[int, int]]:
        # 새 교육과정의 과목은 아직 옛 교육과정의 학년에 열린다. 편성표의 학기를 그대로 쓴다
        return Counter() if "cohort_from" in r else slots.get(plan_key(r)) or slots.get(norm(r["name"])) or Counter()

    # 그 학년의 과목이 하나도 열리지 않았으면, 아직 그 학년이 없는 새 학과다
    running = {r["year"] for r in listing if opened(r)}
    rows = []
    for r in listing:
        found = opened(r)
        year, term, elective = r["year"], r["semester"], r["category"] == "elective"
        if elective and not found and year in running and "cohort_from" not in r:
            continue
        halves = {half for _, half in found}
        if halves and term not in halves:
            term = 3 - term
        if year == 1 and r["category"] != "basic" and not whole:
            year, term = next((place for place in sorted(found) if place[0] == 2), (year, term))
        rows.append(
            {
                "code": r["code"],
                "name": r["name"],
                "year": year,
                "term": term,
                "credits": r["credits"] or 0,
                "must": not elective,
                "sections": sum(found.values()) / (shared[plan_key(r)] or shared[norm(r["name"])] or 1),
            }
        )
    return rows


def build(
    unit_id: str, rows: list[dict[str, Any]], need: int, whole: bool, roadmap: list[dict[str, Any]], guide: set[str]
) -> list[dict[str, Any]]:
    at = {known(i["name"]): i for i in roadmap if i["name"]}
    name = get_catalog().units[unit_id]["name"]
    must, pool = [r for r in rows if r["must"]], [r for r in rows if not r["must"]]
    picks = {known(n) for n in PICKS.get(name, [])} & {known(r["name"]) for r in pool}
    most = max((r["sections"] for r in pool), default=0) or 1
    placed: dict[str, tuple[int, int]] = {}
    load: Counter[tuple[int, int]] = Counter()
    areas: Counter[str] = Counter()

    def add(row: dict[str, Any]) -> None:
        key = known(row["name"])
        placed[key] = (row["year"], row["term"])
        load[row["year"], row["term"]] += row["credits"]
        if key in at:
            areas[at[key]["area"]] += 1

    def score(row: dict[str, Any]) -> float:
        key = known(row["name"])
        points = MANY * row["sections"] / most - load[row["year"], row["term"]] / 3
        if key in picks:
            points += IN_PICKS
        if key in guide:
            points += IN_GUIDE
        if key in at:
            points += IN_ROADMAP + LEVEL.get(at[key]["level"], 1.0) + NEW_AREA / (1 + areas[at[key]["area"]])
        if row["year"] == 1 and not whole:
            points += FIRST_YEAR
        if re.search("현장실습|인턴", row["name"]):
            points += FIELDWORK  # 자리를 구해야 들을 수 있어 모두에게 권하기 어렵다
        return points

    everything = {known(r["name"]) for r in rows}

    def ready(row: dict[str, Any]) -> bool:
        earlier = before(row["name"])
        first = earlier not in everything or earlier in placed and placed[earlier] < (row["year"], row["term"])
        return first and load[row["year"], row["term"]] + row["credits"] <= FULL_TERM[whole]

    for row in must:
        add(row)
    picked: list[dict[str, Any]] = []
    left = need - sum(r["credits"] for r in must)
    while left > 0:
        choices = [r for r in pool if known(r["name"]) not in placed and ready(r)]
        if not choices:
            break
        # 남은 학점을 넘기지 않는 과목이 있으면 그 가운데서 고른다
        best = max([r for r in choices if r["credits"] <= left] or choices, key=score)
        picked.append(best)
        add(best)
        left -= best["credits"]
    if missing := picks - set(placed):
        sys.exit(f"{name}: PICKS의 {missing}이 들어갈 자리가 없다")
    out = sorted(must + picked, key=lambda r: (r["year"], r["term"], not r["must"]))
    return [{k: r[k] for k in ("code", "name", "year", "term", "must")} for r in out]


def guidebook(lines: list[str]) -> set[str]:
    """가이드북의 필수 교과목. 같은 칸에 섞여 나온 교수 소개와 자격증은 과목 이름과 같지 않은 조각이라 걸러진다."""
    kept = [line for line in lines if not re.search("교과 |경력|자격", line) or line.startswith("전공")]
    names = [part for line in kept for part in re.split(r"[•,]", re.sub("^전공(기초|필수) ", "", line))]
    return {known(n) for n in names if len(plain(n)) > 1}


def main(seed_dir: Path) -> None:
    catalog, (slots, shared) = get_catalog(), recent()
    roadmaps = {r["unitId"]: r["items"] for r in json.loads((seed_dir / "roadmaps.json").read_text())["roadmaps"]}
    guides = {
        g["unitId"]: guidebook(g["requiredCourses"] or [])
        for g in json.loads((seed_dir / "track_guide.json").read_text())["guides"]
    }

    def plan(unit_id: str, cohort: int) -> list[dict[str, Any]]:
        whole = catalog.units[unit_id]["type"] in ("department", "major")
        need = catalog.rules_for(cohort)["program_types"]["intensive" if whole else "conv1"]["parts"][0]["subtotal"]
        rows = listed(unit_id, cohort, slots[unit_id], shared, whole)
        return build(unit_id, rows, need, whole, roadmaps.get(unit_id, []), guides.get(unit_id, set()))

    plans, older = {}, {}
    for unit_id in catalog.units:
        if not catalog.unit_courses(unit_id):
            continue
        by_cohort = {cohort: plan(unit_id, cohort) for cohort in COHORTS}
        name = catalog.units[unit_id]["name"]
        placed = {known(i["name"]) for items in by_cohort.values() for i in items}
        if missing := [n for n in PICKS.get(name, []) if known(n) not in placed]:
            sys.exit(f"{name}: PICKS의 {missing}을 열린 과목에서 찾지 못했다")
        plans[unit_id] = by_cohort[COHORTS[-1]]
        for cohort in COHORTS:
            if by_cohort[cohort] != plans[unit_id]:
                older.setdefault(str(cohort), {})[unit_id] = by_cohort[cohort]
    # 교육과정이 바뀐 트랙은 옛 학번의 것이 모두 같다. 마지막 옛 학번 하나로 줄인다
    last = max(older, default=None)
    if last and any(rows != older[last] for rows in older.values()):
        sys.exit("옛 학번끼리 추천이 다르다. 파일의 모양을 바꿔야 한다")
    meta = {
        "note": "학년·학기별 추천 과목. app/seed_standards.py가 DB에 넣는다. scripts/build_college_plans.py가 만든다. "
        "older는 교육과정이 바뀐 트랙의 until학번까지의 추천이다.",
        "sources": ["2026 편성표", "학교 홈페이지의 교과목 로드맵", "2026 트랙가이드북", "2026학년도 강의시간표"],
        "cohorts": COHORTS,
        "until": int(last) if last else None,
    }

    def block(name: str, table: dict[str, list[dict[str, Any]]]) -> list[str]:
        # 과목 하나를 한 줄에 적어 사람이 읽고 견줄 수 있게 한다
        lines = [f' "{name}": {{']
        for i, (unit_id, items) in enumerate(table.items()):
            lines.append(f'  "{unit_id}": [')
            lines.append(",\n".join(f"   {json.dumps(item, ensure_ascii=False)}" for item in items))
            lines.append("  ]" + ("," if i < len(table) - 1 else ""))
        return lines

    body = [f' "meta": {json.dumps(meta, ensure_ascii=False)},', *block("plans", plans), " },"]
    body += [*block("older", older[last] if last else {}), " }"]
    OUT.write_text("\n".join(["{", *body, "}"]) + "\n")
    print(f"{len(plans)}곳, 과목 {sum(map(len, plans.values()))}개 → {OUT}")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(Path(sys.argv[1]))
