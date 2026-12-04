"""국가자격 종목 목록(data/catalog/certificates.json)을 만든다.

사용법: uv run python scripts/build_certificates.py <내려받은 CSV 경로>

원본은 공공데이터포털의 "한국산업인력공단_국가자격 종목 목록 정보" 파일이다
(https://www.data.go.kr/data/15082998/fileData.do). 로그인 없이 내려받을 수 있고, 종목이 자주 바뀌지 않아
주기적으로 갱신하지 않는다. 목록이 낡았다고 느껴질 때 파일을 다시 받아 이 스크립트를 한 번 돌린다.
"""

import csv
import io
import json
import re
import sys
from datetime import date
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "data" / "catalog" / "certificates.json"
SOURCE_URL = "https://www.data.go.kr/data/15082998/fileData.do"
COLUMNS = ("자격구분코드", "자격구분명", "계열명", "종목명")


def read_rows(path: Path) -> list[dict[str, str]]:
    raw = path.read_bytes()
    try:
        text = raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        text = raw.decode("cp949")  # 포털의 CSV는 대개 이 인코딩이다
    rows = list(csv.DictReader(io.StringIO(text)))
    if not rows or tuple(rows[0].keys()) != COLUMNS:
        raise SystemExit(f"칼럼이 예상과 달라요: {list(rows[0].keys()) if rows else '빈 파일'}")
    return rows


def main(path: Path) -> None:
    rows = read_rows(path)
    certificates = [
        {
            "name": r["종목명"].strip(),
            "kind": r["자격구분명"].strip(),
            "kind_code": r["자격구분코드"].strip(),
            "series": r["계열명"].strip(),
        }
        for r in rows
    ]
    names = [c["name"] for c in certificates]
    if len(set(names)) != len(names) or not all(names):
        raise SystemExit("종목명이 비었거나 겹치는 줄이 있어요. 원본을 확인하세요.")
    # 파일 이름 끝의 날짜(예: _20251231)가 자료의 기준일이다.
    stamp = re.search(r"_(\d{4})(\d{2})(\d{2})", path.stem)
    payload = {
        "meta": {
            "source": "공공데이터포털 · 한국산업인력공단_국가자격 종목 목록 정보",
            "source_url": SOURCE_URL,
            "license": "이용허락범위 제한 없음 (공공데이터포털 표기)",
            "as_of": "-".join(stamp.groups()) if stamp else None,
            "downloaded_on": date.today().isoformat(),
            "count": len(certificates),
            "note": "한국산업인력공단이 시행하는 국가기술자격과 국가전문자격만 들어 있다. "
            "다른 기관이 시행하는 국가자격(빅데이터분석기사, 유통관리사, 컴퓨터활용능력, 공인회계사 등)과 "
            "민간·국제 자격(SQLD, 토익, AWS 등)은 없다. 종목코드는 원본 파일에 없어 종목명을 식별자로 쓴다.",
        },
        "certificates": certificates,
    }
    OUT.write_text(json.dumps(payload, ensure_ascii=False, indent=1) + "\n")
    print(f"{len(certificates)}종목 → {OUT}")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    main(Path(sys.argv[1]))
