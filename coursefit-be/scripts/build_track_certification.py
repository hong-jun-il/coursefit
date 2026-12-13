"""트랙(전공) 역량 인증기준을 seed의 graduation_by_unit.json에서 읽어 data/catalog/track_certification.json으로 만든다.

사용법: uv run python scripts/build_track_certification.py <seed 폴더 경로>

2026 트랙가이드북의 "트랙(전공) 역량 인증기준" 글을 글머리표(•)마다 나눈다.
- "다음 조건 중 N개 이상 충족 : A, B, C"는 N과 선택지 A, B, C로 나눈다.
- "다음의 N가지 기준 중 하나 이상을 만족하는 경우 …" 뒤에 "1. … 2. …"로 번호를 단 글은
  번호마다 선택지로 나누고 min은 1이다.
- "다음중 택1", "다음 각 호 중 하나를 충족한 경우 졸업 인증 가능" 같은 머리말은 선택지가 아니라 min 1로 읽는다.
- "~ 권장"으로 끝나는 줄은 기준이 아니므로 버린다.
- 표가 글자만 일렬로 뽑혔거나 ①②③이 글머리표와 엇갈려 나눌 수 없는 단위는 OVERRIDES에 원문과 대조해 손으로 적는다.
- 그 밖의 줄은 그대로 선택지로 둔다. 몇 개를 채워야 하는지는 글에 적혀 있을 때만 넣는다 (min).
글머리표가 줄을 넘어가면 이어 붙인다. 가이드북에 없는 단위는 선택지가 빈 채로 둔다.
"""

import json
import re
import sys
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "data" / "catalog" / "track_certification.json"
# 가이드북 글의 띄어쓰기·오타를 고쳐 화면 문구(시안)에 맞춘다. 뜻은 바꾸지 않는다.
WORDING = {
    "졸업논문발표": "졸업논문 발표",
    "전공 관련 자격증 취득(정보처리기사 등)": "전공 자격증 (정보처리기사 등)",
    "캡스톤디자인발표회 작품 출품": "캡스톤디자인 발표회 작품 출품",
    "캡스톤디자인 발표회 작픔 출품": "캡스톤디자인 발표회 작품 출품",
    "교내·외 공모전 입상": "교내외 공모전 입상",
    # 산업공학·응용산업데이터공학트랙의 학칙 문장을 선택지 길이로 줄인다. 조항 번호(제3조 제2항 등)는 뺀다.
    "트랙에서 인정하는 자격증(제3조 제2항)을 하나 이상 취득하여야 한다.": "트랙이 인정하는 자격증 1개 이상 취득",
    "트랙에서 인정하는 교외 공모전(제3조 제3항)에서 입상하여야 한다.": "트랙이 인정하는 교외 공모전 입상",
    (
        "전국 규모의 학회가 주최하는 학술대회에서 논문을 구두로 발표하거나, "
        "연구재단 등재후보지 수준 이상의 학술지에 논문을 게재하여야 한다."
    ): "전국 규모 학술대회 논문 구두 발표 또는 등재후보지 이상 학술지 논문 게재",
    "트랙에서 인정하는 졸업 논문(작품, 프로젝트 포함)을 제출하여야 한다.": (
        "트랙이 인정하는 졸업 논문(작품, 프로젝트 포함) 제출"
    ),
    # 사회과학대학: 긴 목록은 대표 몇 개만 남기고 "등"으로 줄인다. 기준 점수와 조건은 바꾸지 않는다.
    "공공부문 및 컴퓨터관련 자격증 취득": "공공부문 및 컴퓨터 관련 자격증 취득",
    (
        "영어성적 기준 점수 이상 획득(TOEIC 750점 이상, TOEFL(IBT) 85점 이상, TOEIC Speaking &Writing 각 140점 이상, "
        "TEPS 597점 이상, IELTS 6.0 이상, G-TELP Level2 69점 이상, 오픽 IM2 이상)"
    ): "영어성적 기준 이상 (TOEIC 750, TEPS 597, 오픽 IM2 이상 등)",
    (
        "다음에 해당하는 자격증 중 1개 이상 취득 (회계사, 노무사, 경영지도사, 전산세무, 전산회계 등 "
        "학부에서 인정하는 관련 자격증)"
    ): "학부 인정 자격증 1개 이상 취득 (회계사, 노무사, 경영지도사, 전산세무 등)",
    (
        "다음에 해당하는 자격증 중 1개 이상 취득 (회계사, 노무사, 경영지도사, 데이터분석전문가, 사회조사분석사, "
        "물류관리사, 전자상거래관리사, 전자상거래운용사, 전산세무, 전산회계 등 학부에서 인정하는 관련 자격증)"
    ): "학부 인정 자격증 1개 이상 취득 (회계사, 데이터분석전문가, 사회조사분석사 등)",
    "공인어학성적 기준 점수 이상 획득 (GPA(평점)x200+TOEIC≥1200)": "공인어학성적 기준 이상 (평점×200 + TOEIC ≥ 1200)",
}

# "다음중 택1"처럼 몇 개를 채워야 하는지만 말하는 머리말. 선택지로 두지 않고 min 1로 읽는다.
PICK_ONE = re.compile(r"※?\s*다음\s*(?:각 호\s*)?중\s*(?:택\s*1|하나를 충족한 경우 졸업 인증 가능)")

# 가이드북의 표가 글자만 일렬로 뽑혀 글머리표로 나눌 수 없는 단위. 학과 홈페이지의 졸업요건과 대조해 적는다.
OVERRIDES: dict[str, dict] = {
    # 융합보안학과 (가이드북 130쪽 표, https://www.hansung.ac.kr/CreCon/2791/subview.do).
    # 보안 엔지니어링 역량은 1~5 중 하나, 암호·인증 역량은 1~4 중 하나를 채우면 졸업이다.
    # 앞의 1~4는 두 역량이 같고, 5(정보처리기사)만 보안 엔지니어링 역량에 있다.
    "crecon-2789": {
        "min": 1,
        "options": [
            "교내외 학술대회 발표",
            "학술지 게재",
            "교내외 공모전 입상",
            "캡스톤 디자인 참여",
            "정보처리기사 자격증 (보안 엔지니어링 역량만)",
        ],
    },
    # AI응용학과 (가이드북 128쪽, https://www.hansung.ac.kr/CreCon/2781/subview.do): 세 필수요건을 모두 채운다.
    # 가이드북은 글머리표만 늘어놓았고, 홈페이지에 "아래 필수요건들을 모두 만족"과 적용 대상이 적혀 있다.
    "crecon-2779": {
        "min": 3,
        "options": [
            "졸업 인증 요건 중 1개 이상 (TOEIC 700 이상, 단독 제1저자 논문, 교내외 공모전 참여)",
            "인공지능 캡스톤디자인 이수 (2027년 2월 졸업자부터)",
            "기업연계형 프로젝트 참여 (25학번부터)",
        ],
    },
    # 국제무역트랙 (가이드북 56쪽): ①②③ 중 1개 이상. ③ 기타졸업인증은 셋 중 하나라서 셋으로 나눈다.
    # ②의 언어별 점수(영어·일본어·중국어·FLEX)가 글머리표라 ①②③과 엇갈려 잘렸다.
    "sclscn-5262": {
        "min": 1,
        "options": [
            "국제무역 관련 자격증 (국제무역사 1급, 무역영어 1급, 원산지관리사 등)",
            "공인어학성적 (TOEIC 750, JLPT N2, 新HSK 4급 210점, FLEX 700 이상 등)",
            "관세사 최종시험 합격",
            "무역 관련 공모전(단독) 3위 이내 입상",
            "전공역량 통합논술시험 합격 (트랙 시행)",
        ],
    },
    # 글로벌비즈니스트랙 (가이드북 58쪽): 5가지 중 3가지 이상. 끝의 "※위 5가지 …" 문장이 마지막 글머리표에 붙었다.
    # "같은 인증 기준 내 중복 충족 가능"은 선택지로 나타낼 수 없어 domain-rules.md에 적는다.
    "sclscn-5269": {
        "min": 3,
        "options": [
            "현장연계형 수업학점 취득 또는 프로그램 이수",
            "프로젝트형 수업학점 취득",
            "어학 관련 수업학점 취득(교양필수 이외) 또는 프로그램 이수",
            "취업 또는 관련 프로그램 이수",
            "컴퓨터 활용 관련 수업학점 취득(전필·교양필수 이외) 또는 프로그램 이수 또는 자격 취득",
        ],
    },
    # 기업ㆍ경제분석트랙·경제금융투자트랙 (가이드북 60·62쪽): ③을 채우고 ①과 ② 중 하나를 채운다.
    # 곧 ③을 넣어 2개 이상이므로 min 2에 ③을 "(필수)"로 적는다.
    **{
        unit: {
            "min": 2,
            "options": [
                "전공 39학점 이수 (필수)",
                "공인어학성적 (토익 600, TEPS 520, OPIc IM2, HSK 4급 이상 등)",
                "금융·회계 자격증 (공인회계사, 투자자산운용사, 재무분석사, 전산세무회계 등)",
            ],
        }
        for unit in ("sclscn-5276", "sclscn-5283")
    },
    # 부동산트랙 (가이드북 68쪽): 몇 개를 채워야 하는지는 적혀 있지 않다.
    "sclscn-5315": {
        "min": None,
        "options": [
            "전공 관련 자격증 취득 (지적기사, 공인중개사, 감정평가사 등)",
            "어학 점수 기준 이상 (TOEIC 700, TEPS 527, JPT 650, OPIc IM2 이상 등)",
        ],
    },
    # 스마트도시ㆍ교통계획트랙 (가이드북 70쪽 표): 세부조건 두 가지를 모두 채운다.
    "sclscn-5323": {
        "min": 2,
        "options": ["관련 분야 국가공인자격증(기사) 취득", "High-Success Point 내역"],
    },
}


def kind_of(text: str) -> str | None:
    """선택지를 로드맵에 담은 것과 이어 볼 수 있는 종류."""
    for kind, word in (("capstone", "캡스톤"), ("certificate", "자격증"), ("contest", "공모전"), ("thesis", "논문")):
        if word in text:
            return kind
    return None


def entry(minimum: int | None, options: list[str]) -> dict:
    options = [WORDING.get(o, o) for o in options]
    return {"min": minimum, "options": [{"text": o, "kind": kind_of(o)} for o in options]}


def parse(text: str) -> dict:
    text = text.replace("\u0007", " ")
    numbered = re.match(r"다음의 \d+가지 기준 중 하나 이상을 만족하는 경우[^\n]*\n(.+)", text, re.S)
    if numbered:
        items = re.split(r"(?:^|\n)\d+\.\s*", numbered.group(1))
        return entry(1, [" ".join(i.split()) for i in items if i.strip()])
    bullets = [" ".join(b.split()) for b in text.split("•")]
    options: list[str] = []
    minimum = None
    for b in bullets:
        if not b:
            continue
        m = re.match(r"다음 조건 중 (\d+)개 이상 충족\s*:\s*(.+)", b)
        if m:
            minimum = int(m.group(1))
            options += [o.strip() for o in m.group(2).split(",") if o.strip()]
        elif PICK_ONE.fullmatch(b):
            minimum = 1
        elif not b.endswith("권장"):
            options.append(b)
    return entry(minimum, options)


def main(seed_dir: Path) -> None:
    raw = json.loads((seed_dir / "graduation_by_unit.json").read_text())
    units = json.loads((OUT.parent / "units.json").read_text())["units"]
    known = {u["id"] for u in units}
    out: dict[str, dict] = {}
    for r in raw["requirements"]:
        if r["unitId"] not in known:
            continue
        guide = r.get("guidebook2026") or {}
        if r["unitId"] in OVERRIDES:
            rule = entry(OVERRIDES[r["unitId"]]["min"], OVERRIDES[r["unitId"]]["options"])
        elif guide.get("text"):
            rule = parse(guide["text"])
        else:
            rule = entry(None, [])
        rule["source"] = f"2026 트랙가이드북 {guide['printedPage']}쪽" if guide.get("printedPage") else None
        out[r["unitId"]] = rule
    meta = {
        "builtFrom": "한성대_교육과정_자료/seed/graduation_by_unit.json",
        "collectedOn": raw["meta"].get("collectedOn"),
        "note": "2026 트랙가이드북의 트랙(전공) 역량 인증기준. min은 글에 '몇 개 이상'이 적혀 있을 때만 있다.",
    }
    OUT.write_text(json.dumps({"meta": meta, "tracks": out}, ensure_ascii=False, indent=1) + "\n")
    print(f"tracks {len(out)}, with options {sum(1 for e in out.values() if e['options'])}")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
