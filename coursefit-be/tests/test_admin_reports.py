"""관리자가 신고를 처리한다. 학생과 글은 모두 가상이다."""

from datetime import timedelta

import pytest
from fastapi.testclient import TestClient

from app import clean_photos, community, db, moderation
from app.main import app
from app.store import store
from tests.admins import enter
from tests.test_community import FRESHMAN, SENIOR, WRITER, comment, detail, sign_in, upload, write

AD, ABUSE, ETC = "광고 · 홍보", "욕설 · 비하", "기타"


@pytest.fixture
def client():
    store.reset()
    return TestClient(app)


def report(client, h, kind, target, reason=AD, detail=""):
    body = {"kind": kind, "id": target, "reason": reason, "detail": detail}
    assert client.post("/api/community/reports", headers=h, json=body).status_code == 200


def pending(browser, **params):
    return browser.get("/api/admin/reports", params=params).json()["items"]


def done(browser, **params):
    return browser.get("/api/admin/reports", params={"tab": "done", **params}).json()["items"]


def test_신고를_글마다_묶어_보여준다(client):
    me, a, b = sign_in(WRITER), sign_in(SENIOR), sign_in(FRESHMAN)
    photo = upload(client, me).json()["id"]
    post = write(client, me, title="족보 팝니다", body="다 있어요", photo_ids=[photo]).json()["id"]
    report(client, a, "post", post, ETC, "저작권 문제")
    report(client, b, "post", post, AD)
    ops = enter("community")
    assert ops.get("/api/admin/me").json()["reports"] == 1
    (row,) = pending(ops)
    assert (row["kind"], row["id"], row["text"], row["count"]) == ("post", post, "족보 팝니다", 2)
    assert row["reason"] == ETC  # 수가 같으면 먼저 온 이유

    seen = ops.get(f"/api/admin/reports/post/{post}").json()
    assert (seen["track"], seen["title"], seen["body"]) == ("모바일소프트웨어트랙", "족보 팝니다", "다 있어요")
    assert (seen["nickname"], seen["removed"], seen["count"], seen["before"]) == (f"학생{WRITER[-4:]}", 0, 2, None)
    assert seen["reasons"] == [
        {"reason": ETC, "count": 1, "details": ["저작권 문제"]},
        {"reason": AD, "count": 1, "details": []},
    ]
    (shown,) = seen["photos"]
    assert ops.get(shown["url"]).headers["content-type"] == "image/webp"
    assert WRITER not in str(seen) and SENIOR not in str(seen)  # 학번은 보이지 않는다


def test_삭제하면_학생에게_보이지_않고_되돌리면_다시_보인다(client):
    me, other = sign_in(WRITER), sign_in(SENIOR)
    photo = upload(client, me).json()["id"]
    post = write(client, me, photo_ids=[photo]).json()["id"]
    report(client, other, "post", post)
    ops = enter("community")
    url = f"/api/admin/reports/post/{post}"
    assert ops.post(url, json={"remove": True, "reason": ABUSE}).json() == {"ok": True}

    assert client.get(f"/api/community/posts/{post}", headers=other).status_code == 404
    assert client.get(f"/api/community/photos/{photo}.webp").status_code == 404
    assert pending(ops) == [] and ops.get("/api/admin/me").json()["reports"] == 0
    (row,) = done(ops)
    assert (row["text"], row["result"], row["reason"], row["admin"]) == ("제목", "removed", ABUSE, "커뮤니티 운영")
    assert row["restorable"]
    assert ops.get(f"/api/admin/reports/photos/{photo}.webp").status_code == 200  # 관리자는 숨긴 글의 사진도 본다
    assert ops.post(url, json={"remove": True, "reason": ABUSE}).status_code == 409  # 두 번 처리하지 않는다

    assert ops.post(f"{url}/restore").json() == {"ok": True}
    assert client.get(f"/api/community/posts/{post}", headers=other).status_code == 200
    (row,) = done(ops)
    assert (row["result"], row["reason"], row["restorable"]) == ("restored", ABUSE, False)
    assert ops.post(f"{url}/restore").status_code == 409


def test_이상_없음으로_두면_그대로_보이고_새_신고가_오면_다시_처리_전이_된다(client):
    me, a, b = sign_in(WRITER), sign_in(SENIOR), sign_in(FRESHMAN)
    post = write(client, me).json()["id"]
    report(client, a, "post", post, ABUSE)
    ops = enter("community")
    assert ops.post(f"/api/admin/reports/post/{post}", json={"remove": False}).status_code == 200
    assert client.get(f"/api/community/posts/{post}", headers=a).status_code == 200
    (row,) = done(ops)
    assert (row["result"], row["reason"], row["restorable"]) == ("kept", ABUSE, False)
    report(client, b, "post", post, AD)
    assert [r["count"] for r in pending(ops)] == [2] and done(ops) == []


def test_방금_한_처리는_없던_것으로_하고_다시_처리할_수_있다(client, monkeypatch):
    me, other = sign_in(WRITER), sign_in(SENIOR)
    post = write(client, me, title="다시 볼 글").json()["id"]
    report(client, other, "post", post)
    ops = enter("community")
    url = f"/api/admin/reports/post/{post}"
    for remove in (True, False):
        ops.post(url, json={"remove": remove})
        assert pending(ops) == [] and len(done(ops)) == 1
        assert ops.post(f"{url}/undo").status_code == 200
        assert [r["id"] for r in pending(ops)] == [post] and done(ops) == []
        assert client.get(f"/api/community/posts/{post}", headers=other).status_code == 200
        assert ops.post(f"{url}/undo").status_code == 409  # 되돌릴 처리가 없다
    ops.post(url, json={"remove": True})
    monkeypatch.setattr(moderation, "UNDO_KEEP", timedelta(0))
    assert ops.post(f"{url}/undo").status_code == 409  # 시간이 지나면 처리 완료에서 복구한다
    assert ops.post(f"{url}/restore").status_code == 200
    monkeypatch.undo()
    assert ops.post(f"{url}/undo").status_code == 409
    assert enter("college", "IT공과대학").post(f"{url}/undo").status_code == 403


def test_이상_없음으로_둔_글을_고쳐_쓰면_같은_학생이_다시_신고할_수_있다(client):
    me, other = sign_in(WRITER), sign_in(SENIOR)
    post = write(client, me, title="질문", body="처음 내용").json()["id"]
    report(client, other, "post", post, AD)
    report(client, other, "post", post, ABUSE)  # 처리하기 전에 다시 신고한 것은 처음 것을 그대로 둔다
    ops = enter("community")
    assert [r["reason"] for r in pending(ops)] == [AD]
    ops.post(f"/api/admin/reports/post/{post}", json={"remove": False})
    edited = {"track_id": "eng-4889", "title": "질문", "body": "나쁜 말", "anonymous": False}
    client.put(f"/api/community/posts/{post}", headers=me, json=edited)
    report(client, other, "post", post, ABUSE, "고친 뒤에 욕설이 있어요")
    (row,) = pending(ops)
    assert (row["reason"], row["count"]) == (ABUSE, 1) and done(ops) == []
    seen = ops.get(f"/api/admin/reports/post/{post}").json()
    assert (seen["body"], seen["before"]) == ("나쁜 말", None)
    assert seen["reasons"] == [{"reason": ABUSE, "count": 1, "details": ["고친 뒤에 욕설이 있어요"]}]


def test_댓글을_삭제하면_내용이_학생에게_가지_않고_되돌릴_수_있다(client):
    me, other = sign_in(WRITER), sign_in(SENIOR)
    post = write(client, me, title="조별 과제").json()["id"]
    bad = comment(client, me, post, "번호는 010-0000-0000").json()["id"]
    comment(client, other, post, "지우는 게 좋겠어요", parent_id=bad)
    alone = comment(client, me, post, "답글 없는 댓글").json()["id"]
    report(client, other, "comment", bad, "개인정보 노출")
    report(client, other, "comment", alone)
    ops = enter("community")
    seen = ops.get(f"/api/admin/reports/comment/{bad}").json()
    assert (seen["title"], seen["body"], seen["post"]["title"]) == (None, "번호는 010-0000-0000", "조별 과제")
    assert set(seen["post"]) == {"title", "body"}

    for target in (bad, alone):
        assert ops.post(f"/api/admin/reports/comment/{target}", json={"remove": True}).status_code == 200
    page = client.get(f"/api/community/posts/{post}", headers=other)
    assert "010-0000-0000" not in page.text and "답글 없는 댓글" not in page.text
    (place,) = page.json()["thread"]  # 답글이 달린 댓글만 자리가 남는다
    assert (place["deleted"], place["body"], len(place["replies"])) == (True, "", 1)
    assert page.json()["comments"] == 1

    ops.post(f"/api/admin/reports/comment/{bad}/restore")
    assert [c["body"] for c in detail(client, other, post)["thread"]] == ["번호는 010-0000-0000"]
    assert {r["text"]: r["result"] for r in done(ops)} == {
        "번호는 010-0000-0000": "restored",
        "답글 없는 댓글": "removed",
    }


def test_숨긴_답글도_학생에게_보이지_않는다(client):
    me, other = sign_in(WRITER), sign_in(SENIOR)
    post = write(client, me).json()["id"]
    top = comment(client, me, post, "댓글").json()["id"]
    reply = comment(client, me, post, "나쁜 답글", parent_id=top).json()["id"]
    report(client, other, "comment", reply)
    ops = enter("community")
    ops.post(f"/api/admin/reports/comment/{reply}", json={"remove": True})
    (thread,) = detail(client, other, post)["thread"]
    assert thread["replies"] == []
    # 윗댓글을 지워도 숨긴 답글만 남은 자리는 보이지 않는다
    client.post(f"/api/community/comments/{top}/remove", headers=me)
    assert detail(client, other, post)["thread"] == []


def test_숨긴_댓글은_마지막_답글을_지워도_되돌릴_수_있다(client):
    me, other, third = sign_in(WRITER), sign_in(SENIOR), sign_in(FRESHMAN)
    post = write(client, me).json()["id"]
    ops = enter("community")
    for remover in (other, third):  # 답글을 스스로 지울 때와, 탈퇴해서 지워질 때
        top = comment(client, me, post, "숨길 댓글").json()["id"]
        reply = comment(client, remover, post, "답글", parent_id=top).json()["id"]
        report(client, other, "comment", top)
        ops.post(f"/api/admin/reports/comment/{top}", json={"remove": True})
        if remover is other:
            client.post(f"/api/community/comments/{reply}/remove", headers=other)
        else:
            client.post("/api/me/remove", headers=third)
        assert detail(client, me, post)["thread"] == []  # 답글이 없으면 빈 자리도 보이지 않는다
        assert ops.post(f"/api/admin/reports/comment/{top}/restore").status_code == 200
        assert [c["body"] for c in detail(client, me, post)["thread"]] == ["숨길 댓글"]
        client.post(f"/api/community/comments/{top}/remove", headers=me)


def test_글쓴이가_먼저_지운_것은_처리할_목록에_없다(client):
    me, other = sign_in(WRITER), sign_in(SENIOR)
    post = write(client, me).json()["id"]
    target = comment(client, me, post, "지울 댓글").json()["id"]
    report(client, other, "post", post)
    report(client, other, "comment", target)
    ops = enter("community")
    assert len(pending(ops)) == 2
    client.post(f"/api/community/posts/{post}/remove", headers=me)
    assert pending(ops) == []
    assert ops.post(f"/api/admin/reports/post/{post}", json={"remove": True}).status_code == 409


def test_전에_지운_글의_수와_고치기_전의_내용을_알려준다(client):
    me, other = sign_in(WRITER), sign_in(SENIOR)
    first = write(client, me, title="첫 글").json()["id"]
    second = write(client, me, title="둘째 글", body="나쁜 말").json()["id"]
    for post in (first, second):
        report(client, other, "post", post)
    ops = enter("community")
    ops.post(f"/api/admin/reports/post/{first}", json={"remove": True})
    edited = {"track_id": "eng-4889", "title": "둘째 글", "body": "고친 말", "anonymous": False}
    client.put(f"/api/community/posts/{second}", headers=me, json=edited)
    seen = ops.get(f"/api/admin/reports/post/{second}").json()
    assert (seen["removed"], seen["body"], seen["before"]) == (1, "고친 말", "둘째 글\n\n나쁜 말")
    ops.post(f"/api/admin/reports/post/{first}/restore")
    assert ops.get(f"/api/admin/reports/post/{second}").json()["removed"] == 0  # 복구한 것은 세지 않는다


def test_익명으로_쓴_것이_누구의_것인지_알_수_없다(client):
    me, other = sign_in(WRITER), sign_in(SENIOR)
    named = write(client, me, title="닉네임이 보이는 글").json()["id"]
    hidden = write(client, me, title="익명 글", anonymous=True).json()["id"]
    second = write(client, me, title="익명 글 둘", anonymous=True).json()["id"]
    by_writer = comment(client, me, hidden, "글쓴이의 댓글").json()["id"]  # 학생에게는 닉네임이 보이지 않는다
    anonymous = comment(client, me, named, "익명 댓글", anonymous=True).json()["id"]
    targets = [("post", hidden), ("post", second), ("comment", by_writer), ("comment", anonymous)]
    for kind, target in [("post", named), *targets]:
        report(client, other, kind, target)
    ops = enter("community")

    def look():
        """익명으로 쓴 것마다 관리자가 볼 수 있는 것."""
        return [ops.get(f"/api/admin/reports/{kind}/{target}").json() for kind, target in targets]

    before = look()
    assert all(seen["nickname"] is None and seen["removed"] is None for seen in before)
    # 닉네임이 보이는 글을 지워도 익명 글에서 바뀌는 것이 없다
    ops.post(f"/api/admin/reports/post/{named}", json={"remove": True})
    assert look() == before
    ops.post(f"/api/admin/reports/post/{named}/restore")
    # 익명 글을 지워도 닉네임이 보이는 글에서 바뀌는 것이 없다
    for kind, target in targets:
        ops.post(f"/api/admin/reports/{kind}/{target}", json={"remove": True})
    seen = ops.get(f"/api/admin/reports/post/{named}").json()
    assert (seen["nickname"], seen["removed"]) == (f"학생{WRITER[-4:]}", 0)


def test_찾은_말이_든_것만_보여주고_탭의_수는_그대로다(client):
    me, other = sign_in(WRITER), sign_in(SENIOR)
    for title in ("전공 시험 족보", "팀플 이야기"):
        report(client, other, "post", write(client, me, title=title).json()["id"])
    ops = enter("community")
    found = ops.get("/api/admin/reports", params={"q": " 족보 "}).json()
    assert [r["text"] for r in found["items"]] == ["전공 시험 족보"]
    assert found["counts"] == {"pending": 2, "done": 0}


def test_30일이_지나면_정말로_지워지고_되돌릴_수_없다(client, monkeypatch):
    me, other = sign_in(WRITER), sign_in(SENIOR)
    post = write(client, me).json()["id"]
    hidden = write(client, me, title="숨길 글").json()["id"]
    answered = comment(client, me, post, "나쁜 댓글").json()["id"]
    comment(client, other, post, "답글", parent_id=answered)
    alone = comment(client, me, post, "혼자인 댓글").json()["id"]
    ops = enter("community")
    for kind, target in (("post", hidden), ("comment", answered), ("comment", alone)):
        report(client, other, kind, target)
        ops.post(f"/api/admin/reports/{kind}/{target}", json={"remove": True})
    assert all(r["restorable"] for r in done(ops))
    for module in (community, moderation):
        monkeypatch.setattr(module, "REPORTED_KEEP", timedelta(0))
    assert community.purge_hidden_posts() == 1
    assert not any(r["restorable"] for r in done(ops)) and len(done(ops)) == 3
    for kind, target in (("post", hidden), ("comment", alone)):
        assert ops.post(f"/api/admin/reports/{kind}/{target}/restore").status_code == 409
    # 답글이 달린 댓글은 내용만 지우고 자리를 남긴다. 신고와 처리 기록에도 이유와 때만 남는다
    with store.engine.connect() as conn:
        bodies = [r.body for r in conn.execute(community.COMMENT.select())]
        kept = [
            str(dict(r))
            for t in (db.community_report, db.community_review)
            for r in conn.execute(t.select()).mappings()
        ]
    assert sorted(bodies) == ["", "답글"] and len(kept) == 6
    assert not any(word in row for row in kept for word in ("나쁜 댓글", "숨길 글", "혼자인 댓글"))
    assert {(r["text"], r["reason"]) for r in done(ops)} == {("", AD)}


def test_커뮤니티_운영과_전체_관리자만_신고를_본다(client):
    college = enter("college", "IT공과대학")
    assert college.get("/api/admin/reports").status_code == 403
    assert college.post("/api/admin/reports/post/1", json={"remove": True}).status_code == 403
    assert college.get("/api/admin/me").json()["reports"] == 0
    assert client.get("/api/admin/reports").status_code == 401
    assert enter().get("/api/admin/reports").status_code == 200
    assert enter("community").get(f"/api/admin/reports/photos/{'0' * 32}.webp").status_code == 404


def test_신고되지_않은_글과_사진은_관리자에게도_주지_않는다(client):
    me = sign_in(WRITER)
    photo = upload(client, me).json()["id"]
    post = write(client, me, photo_ids=[photo]).json()["id"]
    ops = enter("community")
    assert ops.get(f"/api/admin/reports/photos/{photo}.webp").status_code == 404
    assert ops.get(f"/api/admin/reports/post/{post}").status_code == 404


def test_지운_글을_쓴_학생이_탈퇴하면_기록에_내용이_남지_않는다(client):
    from tests.test_withdraw import traces

    me, other = sign_in(WRITER), sign_in(SENIOR)
    photo = upload(client, me).json()["id"]
    post = write(client, me, title="남으면 안 되는 제목", photo_ids=[photo]).json()["id"]
    report(client, other, "post", post)
    ops = enter("community")
    ops.post(f"/api/admin/reports/post/{post}", json={"remove": True})
    client.post("/api/me/remove", headers=me)
    assert traces(WRITER) == [] and traces("남으면 안 되는 제목") == []
    assert [(r["text"], r["result"], r["restorable"]) for r in done(ops)] == [("", "removed", False)]
    assert clean_photos.remove(community.take_unused_photos()) == 0  # 사진은 탈퇴할 때 이미 지웠다


def test_탈퇴한_학생의_댓글_자리는_되돌릴_수_없다(client):
    me, other = sign_in(WRITER), sign_in(SENIOR)
    post = write(client, other, track_id="eng-4896").json()["id"]
    top = comment(client, me, post, "숨길 댓글").json()["id"]
    comment(client, other, post, "답글", parent_id=top)
    report(client, other, "comment", top)
    ops = enter("community")
    ops.post(f"/api/admin/reports/comment/{top}", json={"remove": True})
    client.post("/api/me/remove", headers=me)
    assert [r["restorable"] for r in done(ops)] == [False]
    assert ops.post(f"/api/admin/reports/comment/{top}/restore").status_code == 409
    (place,) = detail(client, other, post)["thread"]
    assert place["deleted"]
