"""자격증 기준 데이터(data/catalog/certificates.json)가 쓸 수 있는 모양인지 확인한다."""

import json
from pathlib import Path

DATA = json.loads((Path(__file__).parent.parent / "data" / "catalog" / "certificates.json").read_text())


def test_종목명은_비어_있지_않고_겹치지_않는다():
    names = [c["name"] for c in DATA["certificates"]]
    assert all(names) and len(set(names)) == len(names) == DATA["meta"]["count"]


def test_자격구분은_국가기술자격과_국가전문자격뿐이다():
    assert {(c["kind_code"], c["kind"]) for c in DATA["certificates"]} == {("T", "국가기술자격"), ("S", "국가전문자격")}
    assert all(c["series"] for c in DATA["certificates"])


def test_출처와_기준일이_적혀_있다():
    meta = DATA["meta"]
    assert meta["source_url"].startswith("https://www.data.go.kr/") and meta["as_of"]
    assert {"정보처리기사", "세무사"} <= {c["name"] for c in DATA["certificates"]}


EXTRA = json.loads((Path(__file__).parent.parent / "data" / "catalog" / "certificates_extra.json").read_text())


def test_보충_자격증은_국가자격_목록과_겹치지_않는다():
    national = {c["name"] for c in DATA["certificates"]}
    names = [c["name"] for c in EXTRA["extra"]]
    assert all(names) and len(set(names)) == len(names)
    assert not national & set(names)
    # 가이드북의 어느 트랙에서 나온 이름인지 남아 있어야 한다.
    assert all(c["tracks"] for c in EXTRA["extra"])


def test_가이드북_표기는_국가자격_목록의_종목명으로_이어진다():
    national = {c["name"] for c in DATA["certificates"]}
    for alias in EXTRA["aliases"]:
        assert alias["names"] and set(alias["names"]) <= national, alias["guide_name"]
        assert alias["guide_name"] not in national
