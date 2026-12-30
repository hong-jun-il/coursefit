"""커뮤니티: 글, 댓글, 좋아요, 신고, 사진, 닉네임. 학생은 모두 가상이다 (tests/fixtures/students.json)."""

import threading
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from io import BytesIO
from unittest.mock import Mock

import pytest
from botocore.exceptions import ClientError
from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import select, update

from app import clean_photos, community, db, nicknames
from app.api import community as api
from app.images import MAX_SIDE, BadImage, Photo, to_avatar, to_webp
from app.main import app
from app.photos import BucketPhotos, PhotosUnavailable, photos
from app.store import store
from tests.students import load
from tests.students import sign_in as bare_sign_in

SENIOR, WRITER, FRESHMAN = "2171001", "2471002", "2771003"  # 21학번, 24학번(모바일SW × 빅데이터), 트랙 없는 1학년
MOBILE, BIG, WEB = "eng-4889", "eng-4896", "eng-4910"


def sign_in(student_no: str) -> dict[str, str]:
    """로그인하고 닉네임도 정해 둔 학생. 닉네임 없이 시작하려면 bare_sign_in을 쓴다."""
    h = bare_sign_in(student_no)
    community.set_nickname(student_no, f"학생{student_no[-4:]}")
    return h


@pytest.fixture
def client():
    store.reset()
    return TestClient(app)


def picture(fmt="JPEG", size=(3000, 2000), mode="RGB", **options) -> bytes:
    out = BytesIO()
    Image.new(mode, size, "red").save(out, fmt, **options)
    return out.getvalue()


def opened(data: bytes) -> Image.Image:
    return Image.open(BytesIO(data))


def write(client, h, **values):
    body = {"track_id": MOBILE, "title": "제목", "body": "내용", **values}
    return client.post("/api/community/posts", headers=h, json=body)


def upload(client, h, raw=None):
    return client.post("/api/community/photos", headers=h, content=raw or picture(size=(300, 200)))


def detail(client, h, post_id):
    return client.get(f"/api/community/posts/{post_id}", headers=h).json()


def comment(client, h, post_id, body="댓글", parent_id=None, anonymous=False):
    path = f"/api/community/posts/{post_id}/comments"
    return client.post(path, headers=h, json={"body": body, "parent_id": parent_id, "anonymous": anonymous})


# ---------- 사진 바꾸기 ----------
@pytest.mark.parametrize("fmt", ["JPEG", "PNG", "WEBP", "HEIF"])
def test_무엇을_올려도_작은_WebP가_된다(fmt):
    photo = to_webp(picture(fmt))
    image = opened(photo.data)
    assert image.format == "WEBP"
    assert image.size == (photo.width, photo.height)
    assert max(image.size) == MAX_SIDE and abs(image.width / image.height - 1.5) < 0.01


def test_작은_사진은_키우지_않는다():
    assert to_webp(picture(size=(300, 200)))[1:] == (300, 200)


def test_위치_정보를_지우고_눕힌_사진을_세운다():
    exif = Image.Exif()
    exif[0x0112] = 6  # 오른쪽으로 90도 돌려서 봐야 하는 사진
    exif[0x010F] = "SecretPhone"
    exif.get_ifd(0x8825)[1] = "N"  # 촬영 위치
    raw = picture(exif=exif)
    assert opened(raw).getexif().get_ifd(0x8825)
    photo = to_webp(raw)
    assert photo.height > photo.width
    assert not opened(photo.data).getexif()
    assert b"EXIF" not in photo.data and b"SecretPhone" not in photo.data


def test_XMP에_적힌_정보도_지운다():
    for fmt in ("JPEG", "WEBP", "HEIF"):
        data = to_webp(picture(fmt, xmp=b"<x:xmpmeta>SecretPlace</x:xmpmeta>")).data
        assert b"SecretPlace" not in data and b"XMP " not in data


@pytest.mark.parametrize("mode", ["RGBA", "LA", "P", "L", "CMYK", "I;16"])
def test_색_방식이_달라도_바꾼다(mode):
    raw = picture("TIFF" if mode == "CMYK" else "PNG", (50, 40), mode) if mode not in ("CMYK", "I;16") else None
    if mode == "CMYK":
        out = BytesIO()
        Image.new("CMYK", (50, 40)).save(out, "JPEG")
        raw = out.getvalue()
    elif mode == "I;16":
        out = BytesIO()
        Image.new("I;16", (50, 40), 1000).save(out, "PNG")
        raw = out.getvalue()
    assert opened(to_webp(raw).data).size == (50, 40)


def test_투명한_배경은_남긴다():
    out = BytesIO()
    Image.new("RGBA", (50, 40), (0, 0, 0, 0)).save(out, "PNG")
    assert opened(to_webp(out.getvalue()).data).convert("RGBA").getpixel((5, 5))[3] == 0


@pytest.mark.parametrize("raw", [b"", b"not an image", picture()[:500], picture("GIF", (10, 10)), b"<svg></svg>"])
def test_사진이_아니면_받지_않는다(raw):
    with pytest.raises(BadImage):
        to_webp(raw)


def test_지나치게_큰_사진은_펼치지_않는다(monkeypatch):
    monkeypatch.setattr("app.images.MAX_PIXELS", 100)
    with pytest.raises(BadImage, match="너무 커요"):
        to_webp(picture(size=(20, 20)))


# ---------- 사진 올리기 ----------
def test_요청이_몰려도_사진은_늘_같은_스레드가_바꾼다(monkeypatch):
    # 스레드마다 바꾸면 메모리가 스레드 수만큼 쌓인다 (2026-12-30에 잰 값: 글쓰기만 보낼 때 492MB, 한 스레드면 244MB)
    used = []

    def convert(raw, square=False):
        used.append(threading.get_ident())
        return Photo(raw, 1, 1)

    monkeypatch.setattr("app.images._convert", convert)
    together = threading.Barrier(4)

    def request(n):
        together.wait(timeout=5)  # 요청 넷이 서로 다른 스레드에서 한꺼번에 들어온다
        return (to_avatar if n % 2 else to_webp)(b"photo")

    with ThreadPoolExecutor(max_workers=4) as requests:
        list(requests.map(request, range(4)))
    assert len(used) == 4 and len(set(used)) == 1


def test_사진을_올려_글에_붙인다(client):
    h, other = sign_in(WRITER), sign_in(SENIOR)
    first, second = upload(client, h).json(), upload(client, h).json()
    post_id = write(client, h, photo_ids=[second["id"], first["id"]]).json()["id"]
    shown = detail(client, other, post_id)["photos"]
    assert [p["id"] for p in shown] == [second["id"], first["id"]]  # 고른 순서대로
    got = client.get(shown[0]["url"])  # <img>처럼 로그인 헤더 없이
    assert got.status_code == 200 and got.headers["content-type"] == "image/webp"
    assert opened(got.content).format == "WEBP"


def test_목록에는_첫_사진과_사진_수가_보인다(client):
    h = sign_in(WRITER)
    first, second = upload(client, h).json(), upload(client, h).json()
    write(client, h)
    write(client, h, photo_ids=[second["id"], first["id"]])
    with_photo, plain = client.get("/api/community/posts", headers=h).json()["items"][:2]
    assert (with_photo["photo_url"], with_photo["photo_count"]) == (second["url"], 2)
    assert (plain["photo_url"], plain["photo_count"]) == (None, 0)


def test_올릴_수_없는_사진(client, monkeypatch):
    h = sign_in(WRITER)
    assert client.post("/api/community/photos", content=picture()).status_code == 401
    assert upload(client, h, b"hello").status_code == 422
    monkeypatch.setattr(api, "UPLOAD_MAX", 100)
    assert upload(client, h).status_code == 413
    monkeypatch.undo()
    monkeypatch.setattr(api, "UNUSED_MAX", 1)
    assert upload(client, h).status_code == 200
    assert upload(client, h).status_code == 429


def test_남의_사진이나_다른_글의_사진은_붙일_수_없다(client):
    h, other = sign_in(WRITER), sign_in(SENIOR)
    photo_id = upload(client, h).json()["id"]
    assert write(client, other, track_id=WEB, photo_ids=[photo_id]).status_code == 422
    assert write(client, h, photo_ids=[photo_id]).status_code == 200
    assert write(client, h, photo_ids=[photo_id]).status_code == 422
    assert write(client, h, photo_ids=["0" * 32] * 6).status_code == 422
    # 실패한 글은 남지 않는다
    assert len(client.get("/api/community/posts", headers=h).json()["items"]) == 1
    # 붙은 사진은 "빼기"로 지울 수 없고, 남도 지울 수 없다
    client.post(f"/api/community/photos/{photo_id}/remove", headers=h)
    assert photos.get(photo_id)


@pytest.mark.parametrize("name", ["..%2F..%2Fapp%2Fmain.py", "x.webp", "A" * 32 + ".webp", "0" * 32 + ".webp"])
def test_없는_사진(client, name):
    assert client.get(f"/api/community/photos/{name}").status_code == 404


def test_글에서_뺀_사진과_지운_글의_사진은_바로_지운다(client):
    h = sign_in(WRITER)
    a, b = upload(client, h).json()["id"], upload(client, h).json()["id"]
    post_id = write(client, h, photo_ids=[a, b]).json()["id"]
    body = {"track_id": MOBILE, "title": "고침", "body": "고침", "photo_ids": [b]}
    assert client.put(f"/api/community/posts/{post_id}", headers=h, json=body).status_code == 200
    assert photos.get(a) is None and photos.get(b)
    assert [p["id"] for p in detail(client, h, post_id)["photos"]] == [b]
    client.post(f"/api/community/posts/{post_id}/remove", headers=h)
    assert photos.get(b) is None


def age(table, **ago):
    with store.engine.begin() as conn:
        conn.execute(update(table).values(created_at=datetime.now(UTC) - timedelta(**ago)))


def test_정리_작업은_하루_넘게_안_쓴_사진만_지운다(client, monkeypatch):
    h = sign_in(WRITER)
    old, used = upload(client, h).json()["id"], upload(client, h).json()["id"]
    write(client, h, photo_ids=[used])
    age(db.community_photo, hours=25)
    fresh = upload(client, h).json()["id"]
    # 파일을 못 지우면 기록을 남겨 다음에 다시 한다
    with monkeypatch.context() as m:
        m.setattr(type(photos), "delete", Mock(side_effect=PhotosUnavailable))
        assert clean_photos.main() == 1
    assert community.take_unused_photos() == [old]
    assert clean_photos.main() == 0
    assert photos.get(old) is None and photos.get(used) and photos.get(fresh)


def test_신고된_글을_지우면_숨겨_두었다가_30일_뒤에_지운다(client):
    h, other = sign_in(WRITER), sign_in(SENIOR)
    a, b = upload(client, h).json()["id"], upload(client, h).json()["id"]
    post_id = write(client, h, photo_ids=[a, b]).json()["id"]
    body = {"kind": "post", "id": post_id, "reason": "광고 · 홍보"}
    client.post("/api/community/reports", headers=other, json=body)
    edit = {"track_id": MOBILE, "title": "고침", "body": "고침", "photo_ids": [a]}
    client.put(f"/api/community/posts/{post_id}", headers=h, json=edit)
    assert photos.get(b) and client.get(f"/api/community/photos/{b}.webp").status_code == 404
    client.post(f"/api/community/posts/{post_id}/remove", headers=h)
    assert client.get(f"/api/community/posts/{post_id}", headers=h).status_code == 404
    assert client.get("/api/community/posts", headers=h).json()["items"] == []
    assert photos.get(a) and client.get(f"/api/community/photos/{a}.webp").status_code == 404
    age(db.community_photo, days=31)
    clean_photos.main()
    assert photos.get(a)
    with store.engine.begin() as conn:
        conn.execute(update(db.community_post).values(deleted_at=datetime.now(UTC) - timedelta(days=31)))
    clean_photos.main()
    assert photos.get(a) is None and photos.get(b) is None


def test_버킷에_두기():
    client = Mock()
    files = BucketPhotos(client, "photos")
    files.put("abc", b"x")
    assert client.put_object.call_args.kwargs["Key"] == "community/abc.webp"
    client.get_object.side_effect = ClientError({"Error": {"Code": "NoSuchKey"}}, "GetObject")
    assert files.get("abc") is None
    client.put_object.side_effect = ClientError({"Error": {"Code": "AccessDenied"}}, "PutObject")
    with pytest.raises(PhotosUnavailable):
        files.put("abc", b"x")


def test_저장소가_안_되면_알린다(client, monkeypatch):
    h = sign_in(WRITER)
    monkeypatch.setattr(type(photos), "put", Mock(side_effect=PhotosUnavailable))
    assert upload(client, h).status_code == 503


# ---------- 글 ----------
def test_글은_내_트랙에만_쓴다(client):
    h = sign_in(WRITER)
    assert write(client, h).status_code == write(client, h, track_id=BIG).status_code == 200
    assert write(client, h, track_id=WEB).status_code == 403
    assert write(client, h, title="   ").status_code == 422
    assert write(client, h, title="가" * 61).status_code == 422


def test_트랙이_없는_1학년은_읽고_댓글만_단다(client):
    h, new = sign_in(WRITER), sign_in(FRESHMAN)
    post_id = write(client, h).json()["id"]
    assert client.get("/api/community/tracks", headers=new).json()["mine"] == []
    assert len(client.get("/api/community/posts", headers=new).json()["items"]) == 1
    assert write(client, new).status_code == 403
    assert comment(client, new, post_id).status_code == 200
    # 온보딩에서 트랙을 골라 본 것만으로는 쓸 수 없다
    student = load()[FRESHMAN]
    student.program.track1, student.program.status = MOBILE, "planned"
    store.upsert_student(student)
    with store.engine.begin() as conn:
        values = {"track1_id": MOBILE, "program_status": "planned"}
        conn.execute(update(db.student).where(db.student.c.id == FRESHMAN).values(**values))
    assert write(client, new).status_code == 403


def test_목록은_내_트랙을_섞고_한_트랙만_볼_수도_있다(client):
    h, senior = sign_in(WRITER), sign_in(SENIOR)
    write(client, h, title="모바일")
    write(client, h, title="빅데이터", track_id=BIG)
    write(client, senior, title="웹", track_id=WEB)

    def titles(query=""):
        return [p["title"] for p in client.get(f"/api/community/posts{query}", headers=h).json()["items"]]

    assert titles() == ["빅데이터", "모바일"]
    assert titles(f"?track={WEB}") == ["웹"]
    assert client.get("/api/community/posts?track=x", headers=h).status_code == 422


def test_목록을_이어_받는다(client):
    h = sign_in(WRITER)
    for i in range(api.PAGE + 1):
        write(client, h, title=str(i))
    first = client.get("/api/community/posts", headers=h).json()
    rest = client.get(f"/api/community/posts?before={first['next']}", headers=h).json()
    assert len(first["items"]) == api.PAGE and [p["title"] for p in rest["items"]] == ["0"] and rest["next"] is None


def test_인기글은_매일_오전_10시에_바뀐다():
    def at(text):
        return community.popular_at(datetime.fromisoformat(text)).isoformat()

    assert at("2026-12-11T09:59:59+09:00") == "2026-12-10T10:00:00+09:00"
    assert at("2026-12-11T10:00:00+09:00") == "2026-12-11T10:00:00+09:00"
    assert at("2026-12-11T00:30:00+00:00") == "2026-12-10T10:00:00+09:00"  # 한국 시간 09:30


def test_인기글은_남의_좋아요를_5개_받은_글이다(client, monkeypatch):
    h = sign_in(WRITER)
    others = [sign_in(no) for no in load() if no != WRITER]
    start = datetime(2026, 12, 11, 11, tzinfo=community.KST)

    def clock(**after):
        monkeypatch.setattr(community, "_now", lambda: start + timedelta(**after))

    def like(post_id, who, on=True):
        return client.put(f"/api/community/posts/{post_id}/like", headers=who, json={"on": on})

    def popular():
        return [(p["id"], p["likes"]) for p in client.get("/api/community/posts", headers=h).json()["popular"]]

    clock()  # 12월 11일 오전 11시
    a, b = (write(client, h, title=t).json()["id"] for t in "ab")
    for post_id, count in ((a, 4), (b, 5)):
        for who in others[:count]:
            like(post_id, who)
    assert like(a, h).status_code == 403  # 내 글에는 좋아요를 누를 수 없다
    assert popular() == []
    clock(hours=22, minutes=59)  # 다음 날 09:59
    assert popular() == []
    clock(hours=23)  # 10:00
    assert popular() == [(b, 5)]
    assert detail(client, h, b)["popular"] and not detail(client, h, a)["popular"]
    # 10시가 지나 받은 좋아요는 다음 날 10시에 쳐준다
    clock(hours=24)
    for who in others[4:6]:
        like(a, who)
    assert popular() == [(b, 5)]
    clock(hours=47)
    assert popular() == [(a, 6), (b, 5)]
    clock(days=8)
    assert popular() == []


def test_남의_글과_댓글은_고치거나_지울_수_없다(client):
    h, other = sign_in(WRITER), sign_in(SENIOR)
    post_id = write(client, h).json()["id"]
    c = comment(client, h, post_id).json()["id"]
    body = {"track_id": MOBILE, "title": "x", "body": "x"}
    assert client.put(f"/api/community/posts/{post_id}", headers=other, json=body).status_code == 403
    assert client.post(f"/api/community/posts/{post_id}/remove", headers=other).status_code == 403
    assert client.put(f"/api/community/comments/{c}", headers=other, json={"body": "x"}).status_code == 403
    assert client.post(f"/api/community/comments/{c}/remove", headers=other).status_code == 403


def test_학번은_어디에도_나가지_않는다(client):
    h, other = sign_in(WRITER), sign_in(SENIOR)
    post_id = write(client, h).json()["id"]
    comment(client, other, post_id)
    for path in ("posts", f"posts/{post_id}", "mine", "mine?tab=commented"):
        text = client.get(f"/api/community/{path}", headers=other).text
        assert WRITER not in text and SENIOR not in text and "student_id" not in text
    assert detail(client, other, post_id)["author"] == "24학번"


def test_내_글과_댓글에는_좋아요를_누를_수_없다(client):
    h, other = sign_in(WRITER), sign_in(SENIOR)
    post_id = write(client, h).json()["id"]
    top = comment(client, h, post_id).json()["id"]
    response = client.put(f"/api/community/posts/{post_id}/like", headers=h, json={"on": True})
    assert (response.status_code, response.json()["detail"]) == (403, "내 글에는 좋아요를 누를 수 없어요.")
    response = client.put(f"/api/community/comments/{top}/like", headers=h, json={"on": True})
    assert (response.status_code, response.json()["detail"]) == (403, "내 댓글에는 좋아요를 누를 수 없어요.")
    # 남은 누를 수 있고, 끄는 것은 언제든 된다
    assert client.put(f"/api/community/posts/{post_id}/like", headers=other, json={"on": True}).status_code == 200
    assert client.put(f"/api/community/posts/{post_id}/like", headers=h, json={"on": False}).status_code == 200
    view = detail(client, h, post_id)
    assert (view["likes"], view["liked"]) == (1, False)


# ---------- 댓글 ----------
def test_댓글과_답글(client):
    h, other = sign_in(WRITER), sign_in(SENIOR)
    post_id = write(client, h).json()["id"]
    top = comment(client, other, post_id).json()["id"]
    reply = comment(client, h, post_id, "답글", top).json()["id"]
    assert comment(client, h, post_id, "더", reply).status_code == 422  # 답글에는 답글을 달 수 없다
    client.put(f"/api/community/comments/{top}/like", headers=h, json={"on": True})
    client.put(f"/api/community/comments/{reply}", headers=h, json={"body": "고친 답글"})
    (t,) = detail(client, h, post_id)["thread"]
    assert (t["author"], t["by_writer"], t["mine"], t["likes"], t["liked"]) == ("21학번", False, False, 1, True)
    assert [(r["body"], r["by_writer"], r["mine"]) for r in t["replies"]] == [("고친 답글", True, True)]


def test_답글이_달린_댓글을_지우면_자리만_남는다(client):
    h, other = sign_in(WRITER), sign_in(SENIOR)
    post_id = write(client, h).json()["id"]
    top = comment(client, other, post_id, "지울 말").json()["id"]
    reply = comment(client, h, post_id, "답글", top).json()["id"]
    client.post(f"/api/community/comments/{top}/remove", headers=other)
    view = detail(client, h, post_id)
    assert view["comments"] == 1 and view["thread"][0]["deleted"] and view["thread"][0]["author"] is None
    assert "지울 말" not in str(view)
    assert comment(client, h, post_id, "또", top).status_code == 404
    # 마지막 답글까지 지우면 자리도 사라진다
    client.post(f"/api/community/comments/{reply}/remove", headers=h)
    assert detail(client, h, post_id)["thread"] == []


# ---------- 내 글, 신고 ----------
def test_내_글과_새_댓글_표시(client):
    h, other = sign_in(WRITER), sign_in(SENIOR)
    post_id = write(client, h).json()["id"]

    def mine(who, tab):
        return client.get(f"/api/community/mine?tab={tab}", headers=who).json()["items"]

    comment(client, h, post_id)
    assert [p["new"] for p in mine(h, "written")] == [False]  # 내가 단 댓글은 새 댓글이 아니다
    comment(client, other, post_id)
    assert [p["new"] for p in mine(h, "written")] == [True]
    assert [(p["id"], p["mine"], p["new"]) for p in mine(other, "commented")] == [(post_id, False, False)]
    detail(client, h, post_id)
    assert [p["new"] for p in mine(h, "written")] == [False]
    client.put(f"/api/community/posts/{post_id}/like", headers=other, json={"on": True})
    assert len(mine(other, "liked")) == 1 and mine(other, "written") == []


def test_북마크는_최근에_한_글부터_모아_보고_좋아요와_따로_센다(client):
    h, other = sign_in(WRITER), sign_in(SENIOR)
    first, second = (write(client, h, title=t).json()["id"] for t in ("먼저 쓴 글", "나중에 쓴 글"))

    def keep(who, post_id, on=True):
        return client.put(f"/api/community/posts/{post_id}/bookmark", headers=who, json={"on": on})

    def kept(who):
        return [p["id"] for p in client.get("/api/community/mine?tab=bookmarked", headers=who).json()["items"]]

    assert keep(other, second).json() == {"bookmarked": True}
    keep(other, first)
    keep(other, second)  # 이미 한 북마크를 또 보내도 순서가 바뀌지 않는다
    assert kept(other) == [first, second]
    view = detail(client, other, first)
    assert (view["bookmarked"], view["liked"], view["likes"]) == (True, False, 0)
    # 남이 한 북마크는 글쓴이에게 보이지 않는다. 내 글은 북마크할 수 있다
    assert kept(h) == [] and detail(client, h, first)["bookmarked"] is False
    assert keep(h, first).status_code == 200 and kept(h) == [first]
    assert keep(other, first, on=False).json() == {"bookmarked": False}
    assert kept(other) == [second] and kept(h) == [first]
    # 지운 글은 보관함에서도 사라지고, 다시 북마크할 수 없다
    client.post(f"/api/community/posts/{second}/remove", headers=h)
    assert kept(other) == [] and keep(other, second).status_code == 404


def test_신고된_글을_지우면_북마크에서도_보이지_않는다(client):
    h, other = sign_in(WRITER), sign_in(SENIOR)
    post_id = write(client, h).json()["id"]
    client.put(f"/api/community/posts/{post_id}/bookmark", headers=other, json={"on": True})
    client.post("/api/community/reports", headers=other, json={"kind": "post", "id": post_id, "reason": "기타"})
    client.post(f"/api/community/posts/{post_id}/remove", headers=h)
    assert community.my_posts(SENIOR, "bookmarked") == []


def test_신고(client):
    h, other = sign_in(WRITER), sign_in(SENIOR)
    post_id = write(client, h).json()["id"]

    def send(who, **values):
        body = {"kind": "post", "id": post_id, "reason": "욕설 · 비하", **values}
        return client.post("/api/community/reports", headers=who, json=body).status_code

    assert send(h) == 409
    assert send(other, reason="기타") == 422
    assert send(other) == send(other) == 200
    client.post(f"/api/community/posts/{post_id}/remove", headers=h)
    with store.engine.connect() as conn:
        (row,) = conn.execute(select(db.community_report)).mappings()
    assert row["snapshot"] == "제목\n\n내용" and row["author_id"] == WRITER


# ---------- 닉네임과 익명 ----------
def nickname(client, h, name):
    return client.put("/api/community/nickname", headers=h, json={"nickname": name})


def problem(client, h, name):
    return client.get("/api/community/nickname", headers=h, params={"name": name}).json()["problem"]


@pytest.mark.parametrize(
    ("name", "expected"),
    [
        ("새벽코딩", None),
        ("Dawn24", None),
        ("새", "short"),
        ("열한글자가넘는닉네임이야", "long"),
        ("새벽 코딩", None),
        ("새벽  코딩", "chars"),
        ("새벽 코딩 중", "chars"),
        ("ㅋㅋㅋ", "chars"),
        ("코딩!", "chars"),
        ("운영자", "reserved"),
        ("CourseFit팀", "reserved"),
        ("익명이", "reserved"),
    ],
)
def test_닉네임의_꼴(name, expected):
    assert api.nickname_problem(name) == expected


def test_지어_준_닉네임은_모두_쓸_수_있는_꼴이다():
    assert len(set(nicknames.ALL)) == len(nicknames.ADJECTIVES) * len(nicknames.ANIMALS)
    assert [name for name in nicknames.ALL if api.nickname_problem(name) is not None] == []


def test_닉네임은_남이_쓰는_것을_피해_고른다():
    taken = {name.lower() for name in nicknames.ALL[1:]}
    assert nicknames.pick(taken) == nicknames.ALL[0]
    # 조합이 다 차면 짧은 조합 뒤에 숫자를 붙인다
    full = nicknames.pick({name.lower() for name in nicknames.ALL})
    assert full not in nicknames.ALL and api.nickname_problem(full) is None


def test_닉네임이_없던_학생도_커뮤니티를_열면_닉네임을_받는다(client):
    h = bare_sign_in(WRITER)
    me = client.get("/api/community/me", headers=h).json()
    assert me["nickname"] in nicknames.ALL
    assert (me["author"], me["changeable_at"]) == ("24학번", None)
    # 다시 열어도 같은 이름이다
    assert client.get("/api/community/me", headers=h).json()["nickname"] == me["nickname"]
    post_id = write(client, h).json()["id"]
    assert detail(client, h, post_id)["nickname"] == me["nickname"]


def test_닉네임_없이_바로_글을_써도_이름을_받는다(client):
    h, other = bare_sign_in(WRITER), bare_sign_in(SENIOR)
    post_id = write(client, h).json()["id"]
    assert comment(client, other, post_id).status_code == 200
    view = detail(client, h, post_id)
    assert view["nickname"] in nicknames.ALL
    assert view["thread"][0]["nickname"] in nicknames.ALL


def test_받은_닉네임은_바로_한_번_바꿀_수_있다(client, monkeypatch):
    h = bare_sign_in(WRITER)
    start = datetime(2026, 12, 12, 3, tzinfo=UTC)
    monkeypatch.setattr(community, "_now", lambda: start)
    client.get("/api/community/me", headers=h)
    changed = nickname(client, h, "새벽 코딩").json()
    assert changed["nickname"] == "새벽 코딩"
    assert datetime.fromisoformat(changed["changeable_at"]) == start + timedelta(days=30)
    assert nickname(client, h, "밤샘코딩").status_code == 409


def test_닉네임을_정하면_글과_댓글에_보인다(client):
    h, other = bare_sign_in(WRITER), bare_sign_in(SENIOR)
    assert problem(client, h, "새벽코딩") is None
    assert nickname(client, h, "새벽코딩").json()["nickname"] == "새벽코딩"
    # 대소문자만 달라도 남의 것이면 쓸 수 없다
    assert nickname(client, other, "Dawn").status_code == 200
    assert problem(client, h, "dawn") == "taken"
    assert nickname(client, h, "DAWN").json()["detail"] == "이미 사용 중인 닉네임이에요."
    assert nickname(client, h, "새").json()["detail"] == "2자 이상 써 주세요"
    # 지금 내 닉네임은 쓸 수 있다고 본다
    assert problem(client, h, "새벽코딩") is None

    post_id = write(client, h).json()["id"]
    comment(client, other, post_id)
    comment(client, h, post_id)
    view = detail(client, other, post_id)
    assert view["nickname"] == "새벽코딩"
    assert [c["nickname"] for c in view["thread"]] == ["Dawn", "새벽코딩"]
    feed = client.get("/api/community/posts", headers=h).json()["items"]
    assert feed[0]["nickname"] == "새벽코딩"


def test_익명_글은_글쓴이의_댓글도_익명이다(client):
    h, other = sign_in(WRITER), sign_in(SENIOR)
    post_id = write(client, h, anonymous=True).json()["id"]
    comment(client, other, post_id)
    comment(client, h, post_id)
    view = detail(client, other, post_id)
    assert view["nickname"] is None
    assert [(c["nickname"], c["by_writer"]) for c in view["thread"]] == [("학생1001", False), (None, True)]
    # 고칠 때 익명을 끄면 닉네임이 보인다
    client.put(f"/api/community/posts/{post_id}", headers=h, json={"track_id": MOBILE, "title": "제목", "body": "내용"})
    assert detail(client, other, post_id)["nickname"] == "학생1002"


def test_닉네임은_30일에_한_번_바꾼다(client, monkeypatch):
    h = bare_sign_in(WRITER)
    start = datetime(2026, 12, 12, 3, tzinfo=UTC)
    monkeypatch.setattr(community, "_now", lambda: start)
    changeable = nickname(client, h, "새벽코딩").json()["changeable_at"]
    assert datetime.fromisoformat(changeable) == start + timedelta(days=30)
    # 같은 닉네임을 다시 보내면 그대로 둔다
    assert nickname(client, h, "새벽코딩").status_code == 200
    response = nickname(client, h, "밤샘코딩")
    assert response.status_code == 409
    assert response.json()["detail"] == "닉네임은 30일에 한 번 바꿀 수 있어요. 2027년 1월 11일부터 바꿀 수 있어요."
    monkeypatch.setattr(community, "_now", lambda: start + timedelta(days=30))
    assert nickname(client, h, "밤샘코딩").json()["nickname"] == "밤샘코딩"


# ---------- 프로필 사진 ----------
def avatar(client, h, raw=None):
    return client.post("/api/community/avatar", headers=h, content=raw or picture(size=(600, 300)))


def test_프로필_사진은_가운데를_정사각형으로_잘라_둔다(client):
    h = sign_in(WRITER)
    assert client.get("/api/community/me", headers=h).json()["avatar_url"] is None
    url = avatar(client, h).json()["avatar_url"]
    assert client.get("/api/community/me", headers=h).json()["avatar_url"] == url
    image = opened(client.get(url).content)
    assert (image.format, image.size) == ("WEBP", (256, 256))
    assert avatar(client, h, b"not an image").status_code == 422


def test_프로필_사진은_댓글에_보이고_익명이면_숨긴다(client):
    h, other = sign_in(WRITER), sign_in(SENIOR)
    url = avatar(client, h).json()["avatar_url"]
    shown = write(client, h).json()["id"]
    comment(client, h, shown)
    assert detail(client, other, shown)["thread"][0]["avatar_url"] == url
    assert detail(client, other, shown)["avatar_url"] == url
    hidden = write(client, h, anonymous=True).json()["id"]
    comment(client, h, hidden)
    assert detail(client, other, hidden)["thread"][0]["avatar_url"] is None
    assert detail(client, other, hidden)["avatar_url"] is None


def test_프로필_사진을_바꾸거나_지우면_전_사진은_보이지_않는다(client):
    h = sign_in(WRITER)
    first = avatar(client, h).json()["avatar_url"]
    second = avatar(client, h).json()["avatar_url"]
    assert first != second
    assert client.get(first).status_code == 404 and client.get(second).status_code == 200
    assert client.post("/api/community/avatar/remove", headers=h).json()["avatar_url"] is None
    assert client.get(second).status_code == 404
    # 글 사진 주소로는 프로필 사진을 받을 수 없다
    third = avatar(client, h).json()["avatar_url"]
    assert client.get(third.replace("/avatars/", "/photos/")).status_code == 404


# ---------- 익명 댓글 ----------
def test_익명으로_단_댓글은_닉네임과_사진을_숨긴다(client):
    h, other = sign_in(WRITER), sign_in(SENIOR)
    avatar(client, other)
    post_id = write(client, h).json()["id"]
    top = comment(client, other, post_id, anonymous=True).json()["id"]
    comment(client, other, post_id, "답글", top, anonymous=True)
    comment(client, other, post_id)
    a, b = detail(client, h, post_id)["thread"]
    assert (a["nickname"], a["avatar_url"], a["author"]) == (None, None, "21학번")
    assert (a["replies"][0]["nickname"], a["replies"][0]["avatar_url"]) == (None, None)
    assert b["nickname"] == "학생1001" and b["avatar_url"] is not None
    # 내가 단 익명 댓글도 내 것으로는 보인다
    assert detail(client, other, post_id)["thread"][0]["mine"] is True


def test_닉네임이_보이는_글에_글쓴이가_익명으로_달면_글쓴이_표시도_숨긴다(client):
    h = sign_in(WRITER)
    post_id = write(client, h).json()["id"]
    comment(client, h, post_id, anonymous=True)
    (c,) = detail(client, h, post_id)["thread"]
    assert (c["nickname"], c["by_writer"], c["mine"]) == (None, False, True)


def test_내_익명_글에는_늘_익명으로_단다(client):
    h, other = sign_in(WRITER), sign_in(SENIOR)
    post_id = write(client, h, anonymous=True).json()["id"]
    comment(client, h, post_id, anonymous=False)
    # 글을 고쳐 익명을 꺼도, 익명으로 단 댓글은 그대로 익명이다
    client.put(f"/api/community/posts/{post_id}", headers=h, json={"track_id": MOBILE, "title": "제목", "body": "내용"})
    (c,) = detail(client, other, post_id)["thread"]
    assert (c["nickname"], c["by_writer"]) == (None, False)
