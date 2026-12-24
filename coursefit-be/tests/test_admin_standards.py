"""관리자의 졸업요건과 교육과정 화면. 학생은 모두 가상이다."""

import pytest
from fastapi.testclient import TestClient

from app.catalog import get_catalog
from app.main import app
from app.store import store
from tests.admins import enter
from tests.students import sign_in
from tests.test_api import finish_confirmed
from tests.test_timetable import open_lectures

IT, BIG, WEB, DESIGN = "IT공과대학", "eng-4896", "eng-4910", "design-5105"
G, C, P = "/api/admin/graduation", "/api/admin/certification", "/api/admin/curriculum"


@pytest.fixture(autouse=True)
def empty():
    store.reset()


def column(browser, cohort):
    return next(s for s in browser.get(G).json()["standards"] if s["cohort_from"] == cohort)


# 화면처럼, 방금 읽은 version을 함께 보내 고친다. action이 없으면 저장이다
def grad(browser, cohort, action="", json=None):
    params = {"version": column(browser, cohort)["version"]}
    return browser.request("POST" if action else "PUT", f"{G}/{cohort}{action}", params=params, json=json)


def cert(browser, action="", json=None):
    params = {"version": browser.get(f"{C}/{BIG}").json()["version"]}
    return browser.request("POST" if action else "PUT", f"{C}/{BIG}{action}", params=params, json=json)


def plan(browser, cohort=2026, unit=BIG):
    r = browser.get(f"{P}/{unit}", params={"cohort": cohort})
    assert r.status_code == 200, r.text
    return r.json()


def course(browser, action="", json=None, cohort=2026):
    params = {"cohort": cohort, "version": plan(browser, cohort)["version"]}
    return browser.request("POST" if action else "PUT", f"{P}/{BIG}{action}", params=params, json=json)


# ---------- 고르는 칸 ----------
def test_단과대_관리자에게는_맡은_단과대의_트랙만_준다():
    everything = enter().get("/api/admin/units").json()["colleges"]
    assert len(everything) == 5
    names = [u["id"] for c in everything for d in c["divisions"] for u in d["units"]]
    assert sorted(names) == sorted(get_catalog().selectable_units())
    (mine,) = enter("college", IT).get("/api/admin/units").json()["colleges"]
    assert mine["name"] == IT and [d["name"] for d in mine["divisions"]][0] == "컴퓨터공학부"


# ---------- 공통 요건 ----------
def test_학번마다의_기준과_학생_수를_준다():
    for student in ("2171001", "2471002", "2771003"):
        sign_in(student)
    page = enter().get(G).json()
    assert page["editable"]
    # 5명이 안 되는 수는 비워서 준다. 한 명도 없는 것은 0이다
    assert [(s["cohort_from"], s["cohort_to"], s["students"]) for s in page["standards"]] == [
        (2017, 2018, 0),
        (2019, 2023, None),
        (2024, None, None),
    ]
    assert [(s["active"] is None, s["draft"] is None) for s in page["standards"]] == [
        (False, True),
        (False, True),
        (False, True),
    ]


def test_새_학번의_기준을_만들면_앞의_기준을_옮겨_놓고_앞의_기준은_그_전_학번까지가_된다():
    master = enter()
    assert master.post(G, json={"cohort_from": 2027}).status_code == 200
    assert column(master, 2024)["cohort_to"] == 2026
    new = column(master, 2027)
    assert (new["cohort_to"], new["active"], new["draft"]) == (None, None, column(master, 2024)["active"])
    assert master.post(G, json={"cohort_from": 2027}).status_code == 409
    assert master.post(G, json={"cohort_from": 2099}).status_code == 422
    # 잘못 만들었으면 버린다
    assert grad(master, 2027, "/discard").status_code == 200
    assert column(master, 2024)["cohort_to"] is None
    assert master.put(f"{G}/2027", params={"version": 2}, json={}).status_code == 404
    assert master.post(G, json={"cohort_from": 2027}).status_code == 200  # 지운 학번도 다시 만들 수 있다


def test_임시_저장은_빈칸이_있어도_되고_적용은_다_적어야_한다():
    master = enter()
    draft = {**column(master, 2017)["active"], "gpa": 2.5, "points": None}
    assert grad(master, 2017, json=draft).status_code == 200
    assert column(master, 2017)["draft"]["points"] is None
    failed = grad(master, 2017, "/apply", draft)
    assert (failed.status_code, failed.json()["detail"]) == (422, "비교과 칸을 채워 주세요.")
    assert grad(master, 2017, "/apply", {**draft, "points": 800}).status_code == 200
    done = column(master, 2017)
    assert (done["active"]["points"], done["active"]["gpa"], done["draft"]) == (800, 2.5, None)


def test_적용하면_그_학번_학생의_화면이_바뀌고_이력으로_되돌린다():
    student = sign_in("2471002")
    client = TestClient(app)
    client.post("/api/onboarding/consent", headers=student)

    def total():
        return client.get("/api/onboarding/steps/summary", headers=student).json()["check"]["total"]["required"]

    master = enter()
    data = {**column(master, 2024)["active"], "total": 133}
    assert total() == 130
    grad(master, 2024, "/apply", data)
    assert total() == 133
    rows = master.get(f"{G}/history").json()["items"]
    assert [(r["key"], r["admin"], r["current"]) for r in rows] == [("2024", "학사운영팀", True), ("2024", None, False)]
    assert rows[0]["changes"] == [{"name": "졸업학점", "note": "130학점 → 133학점"}]
    assert grad(master, 2024, "/restore", {"id": 0}).status_code == 200
    assert total() == 130
    assert grad(master, 2024, "/restore", {"id": 999}).status_code == 404


def test_적용한_기준이_학생의_여러_화면에_함께_쓰인다():
    client, master = TestClient(app), enter()
    student = finish_confirmed(client, "2471002")  # 24학번, 모바일소프트웨어 × 빅데이터
    changed = {"total": 133, "points": 900, "conv1": [42, 39], "conv2": [60, 21], "intensive": 81}
    data = {**column(master, 2024)["active"], **changed}
    assert grad(master, 2024, "/apply", data).status_code == 200
    items = {"required": [{"text": "졸업논문"}], "optional": [{"text": "캡스톤디자인", "cohort_from": 2025}], "min": 1}
    assert cert(master, json=items).status_code == 200 and cert(master, "/apply").status_code == 200

    home = client.get("/api/home", headers=student).json()
    needs = home["requirements"]
    assert (needs["credits"]["required"], needs["points"]["required"]) == (133, 900)
    assert home["student"]["program"]["short"] == "42 + 39"
    assert [r["required"] for r in home["breakdown"] if r["kind"] == "track"] == [42, 39]
    # 25학번부터인 항목은 24학번에게 보이지 않는다
    assert [o["text"] for o in needs["certs"]["tracks"][1]["options"]] == ["졸업논문"]
    detail = client.get(f"/api/tracks/{BIG}", headers=student).json()["certification"]
    assert (detail["min"], detail["options"]) == (1, ["졸업논문"])


def test_두_관리자가_함께_고치면_나중_것이_앞의_것을_덮어쓰지_않는다():
    first, second = enter(), enter(email="b@example.com")
    seen = column(first, 2024)  # 두 사람이 같은 화면을 열었다
    late = {"params": {"version": seen["version"]}, "json": {**seen["active"], "total": 133}}
    assert grad(second, 2024, "/apply", {**seen["active"], "points": 900}).status_code == 200
    blocked = first.post(f"{G}/2024/apply", **late)
    assert blocked.status_code == 409 and "다른 관리자" in blocked.json()["detail"]
    assert first.put(f"{G}/2024", **late).status_code == 409
    now = column(first, 2024)
    assert (now["active"]["points"], now["active"]["total"], now["draft"]) == (900, 130, None)
    # 졸업 인증: 내가 본 초안이 아니라 그 사이에 바뀐 초안을 적용하지 않는다
    version = first.get(f"{C}/{BIG}").json()["version"]
    cert(second, json={"required": [{"text": "졸업논문"}]})
    assert first.post(f"{C}/{BIG}/apply", params={"version": version}).status_code == 409
    # 교육과정
    version = plan(first)["version"]
    item = {"code": "V020002", "name": "자료구조", "year": 2, "term": 1, "must": False}
    assert course(second, json={"items": [item]}).status_code == 200
    params = {"cohort": 2026, "version": version}
    assert first.put(f"{P}/{BIG}", params=params, json={"items": []}).status_code == 409
    assert [i["name"] for i in plan(first)["items"]] == ["자료구조"]
    assert first.put(f"{P}/{BIG}", params={"cohort": 2026}, json={"items": []}).status_code == 422  # 꼭 보내야 한다


def test_단과대_관리자는_공통_요건을_보기만_한다():
    college = enter("college", IT)
    page = college.get(G).json()
    assert page["editable"] is False and len(page["standards"]) == 3
    data = page["standards"][2]["active"]
    assert grad(college, 2024, json=data).status_code == 403
    assert grad(college, 2024, "/apply", data).status_code == 403
    assert college.post(G, json={"cohort_from": 2027}).status_code == 403
    assert grad(college, 2017, "/discard").status_code == 403
    assert grad(college, 2024, "/restore", {"id": 0}).status_code == 403
    assert enter("community").get(G).status_code == 403


# ---------- 학부별 요건 ----------
def test_초안을_적용하고_고쳐서_다시_적용한다():
    sign_in("2171001")
    college = enter("college", IT)
    page = college.get(f"{C}/{BIG}").json()
    assert (page["unit"]["name"], page["students"], page["active"]["min"]) == ("빅데이터트랙", None, None)
    draft = page["draft"]
    assert [i["text"] for i in draft["required"]] == ["캡스톤디자인 발표회 작품 출품"] and not draft["optional"]
    assert cert(college, "/apply").status_code == 200
    again = cert(college, "/apply")
    assert (again.status_code, again.json()["detail"]) == (409, "임시 저장한 내용이 없어요.")

    changed = {**draft, "required": [*draft["required"], {"text": "캡스톤디자인 이수", "cohort_from": 2025}]}
    assert cert(college, json=changed).status_code == 200
    page = college.get(f"{C}/{BIG}").json()
    assert page["active"] == draft and page["draft"]["required"][1]["cohort_from"] == 2025
    cert(college, "/apply")
    rows = college.get(f"{C}/{BIG}/history").json()["items"]
    assert rows[0]["changes"] == [{"name": "캡스톤디자인 이수", "note": "꼭 할 항목에 넣음"}]
    assert (rows[0]["admin"], len(rows)) == (IT, 3)
    cert(college, "/restore", {"id": rows[1]["id"]})
    assert college.get(f"{C}/{BIG}").json()["active"] == draft


def test_작성_중인_것을_버린다():
    master = enter()
    cert(master, "/discard")
    page = master.get(f"{C}/{BIG}").json()
    assert page["draft"] is None and page["active"]["min"] is None


def test_잘못된_졸업_인증은_저장하지_않는다():
    master = enter()
    item = {"text": "졸업논문"}
    for body in ({}, {"optional": [item], "min": 2}, {"required": [item], "optional": [item], "min": 1}):
        assert cert(master, json=body).status_code == 422
    assert cert(master, json={"required": [item, item]}).status_code == 422
    assert master.get(f"{C}/없는트랙").status_code == 404
    assert master.get(f"{C}/crecon-2762").status_code == 404  # 상상력인재학부는 트랙이 아니다


def test_다른_단과대의_트랙은_볼_수도_고칠_수도_없다():
    college, params = enter("college", IT), {"cohort": 2026, "version": 0}
    cert_body, plan_body, back = {"required": [{"text": "졸업논문"}]}, {"items": []}, {"id": 0}
    routes = [
        ("GET", f"{C}/{{}}", None),
        ("PUT", f"{C}/{{}}", cert_body),
        ("POST", f"{C}/{{}}/apply", None),
        ("POST", f"{C}/{{}}/discard", None),
        ("GET", f"{C}/{{}}/history", None),
        ("POST", f"{C}/{{}}/restore", back),
        ("GET", f"{P}/{{}}", None),
        ("POST", f"{P}/{{}}/preview", plan_body),
        ("PUT", f"{P}/{{}}", plan_body),
        ("GET", f"{P}/{{}}/history", None),
        ("POST", f"{P}/{{}}/restore", back),
    ]
    for method, path, body in routes:
        blocked = college.request(method, path.format(DESIGN), params=params, json=body)
        assert (blocked.status_code, blocked.json()["detail"]) == (403, "담당 단과대의 트랙이 아니에요."), path
        # 맡은 단과대의 것은 막지 않는다 (같은 요청이 다른 까닭으로 막힌 것이 아니다)
        assert college.request(method, path.format(BIG), params=params, json=body).status_code != 403, path


# ---------- 교육과정 ----------
def test_편성표대로_채워_저장하고_다음_학번에_복사한다():
    college = enter("college", IT)
    empty = plan(college)
    assert empty["items"] == [] and empty["before"] is None and 2026 in empty["cohorts"]
    assert len(empty["courses"]) == 44 and len(empty["by_curriculum"]) == 13
    first = empty["by_curriculum"][0]
    assert (first["name"], first["year"], first["term"], first["must"]) == ("컴퓨터프로그래밍", 1, 1, True)
    listed = next(c for c in empty["courses"] if c["name"] == "컴퓨터프로그래밍")
    assert (listed["category"], listed["credits"], listed["tags"]) == ("전기", 3, [None, None])

    preview = college.post(f"{P}/{BIG}/preview?cohort=2026", json={"items": empty["by_curriculum"]}).json()
    assert preview == {"changes": [{"name": "추천 과목", "note": "13과목 넣음"}], "students": 0}
    assert course(college, json={"items": empty["by_curriculum"]}).status_code == 200
    assert [i["name"] for i in plan(college)["items"]] == [i["name"] for i in empty["by_curriculum"]]
    nxt = plan(college, 2027)
    assert nxt["items"] == [] and nxt["before"]["cohort"] == 2026 and len(nxt["before"]["items"]) == 13
    (row,) = college.get(f"{P}/{BIG}/history?cohort=2026").json()["items"]
    assert row["current"] and row["changes"] == preview["changes"]


def test_추천을_쓰게_될_학생이_5명보다_적으면_몇_명인지_보이지_않는다():
    sign_in("2171001")  # 빅데이터트랙을 듣는 21학번 한 명
    shown = enter().post(f"{P}/{BIG}/preview?cohort=2021", json={"items": []}).json()
    assert shown == {"changes": [], "students": None}


def test_편성표에_없거나_두_번_든_과목은_저장하지_않는다():
    master = enter()
    item = {"code": "V020002", "name": "자료구조", "year": 2, "term": 1, "must": False}
    unknown = course(master, json={"items": [{**item, "code": "X1", "name": "없는 과목"}]})
    assert (unknown.status_code, unknown.json()["detail"]) == (422, "없는 과목 과목이 편성표에 없어요.")
    for items in ([item, {**item, "year": 3}], [{**item, "year": 5}]):
        assert course(master, json={"items": items}).status_code == 422
    assert plan(master)["items"] == []


def test_이력으로_되돌린다():
    master = enter()
    item = {"code": "V020002", "name": "자료구조", "year": 2, "term": 1, "must": False}
    course(master, json={"items": [item]})
    course(master, json={"items": [{**item, "must": True}]})
    rows = master.get(f"{P}/{BIG}/history?cohort=2026").json()["items"]
    assert [r["changes"][0]["note"] for r in rows] == ["추천 → 필수", "1과목 넣음"]
    course(master, "/restore", {"id": rows[1]["id"]})
    assert plan(master)["items"][0]["must"] is False
    assert course(master, "/restore", {"id": rows[1]["id"]}, cohort=2025).status_code == 404


def test_최근에_열리지_않은_과목에_표시가_붙는다():
    def tags(browser):
        return {tuple(c["tags"]) for c in plan(browser)["courses"]}

    open_lectures("2026-1")  # 가상 강의만 열려서 이 트랙의 과목은 하나도 열리지 않았다
    assert tags(enter()) == {(None, None)}  # 2학기의 강의를 몰라 폐강인지 학기가 바뀐 것인지 알 수 없다
    open_lectures("2026-2")
    page = plan(enter(email="b@example.com"))
    assert {tuple(c["tags"]) for c in page["courses"]} == {("폐강", "폐강")}
    assert all(i["must"] for i in page["by_curriculum"])  # 열리지 않은 전공선택은 채우지 않는다
