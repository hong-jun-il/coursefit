# 데이터베이스

PostgreSQL은 Docker로만 관리한다 (`docker-compose.yml`, 컨테이너 `coursefit-db`, 포트 5432, 데이터는 `coursefit-db` 볼륨).
계정과 비밀번호는 저장소에 적지 않는다. 저장소 최상위의 `.env`에 두고(`.env.example`을 복사해 만든다), docker compose와 백엔드가 함께 읽는다. 다른 DB에 붙을 때는 `DATABASE_URL`을 넣는다.

```bash
docker compose up -d db
```

| 데이터베이스     | 쓰임                                                                          |
| ---------------- | ----------------------------------------------------------------------------- |
| `coursefit`      | 개발. 백엔드가 시작할 때 테이블이 없으면 만든다. 학생 행은 로그인할 때 생긴다 |
| `coursefit_test` | 테스트를 PostgreSQL에서 돌릴 때 (`TEST_DATABASE_URL`)                         |

## 테이블

정의는 `coursefit-be/app/db.py`에 있다 (SQLAlchemy Core).
그림으로 보려면 [schema.dbml](schema.dbml)을 dbdiagram.io에 붙여 넣는다. 테이블을 바꾸면 `uv run python scripts/export_dbml.py`로 다시 만든다.

| 테이블                                          | 내용                                                                                                                                                    |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `student`                                       | 학번, 소속, 입학 연도, 학년, 이수 유형과 트랙, 처음 로그인한 때                                                                                         |
| `onboarding`                                    | 학생당 1행. 갈래, 동의, 완료 시각, 단계에서 답한 내용(JSON)                                                                                             |
| `roadmap`                                       | 온보딩을 마치며 만든 로드맵 (탐색 로드맵 여러 개 또는 확정 로드맵 1개). 확정 로드맵의 `data`에 고른 MD(`md`)와 학점 인정 항목도 들어간다                |
| `program`                                       | 비교과 프로그램. 백엔드의 예약 수집이 스마트자기관리시스템에서 읽어 넣는다                                                                              |
| `saved_program`                                 | 학생이 담아 둔 비교과 프로그램 (학번, 프로그램 번호)                                                                                                    |
| `lecture`                                       | 개설 강의. 한 학기의 분반 하나가 1행. 요일별 시간과 강의실, 교수, 학교에서 받은 원본이 들어 있다. 학교 목록에서 빠지면 지우지 않고 `closed_at`을 적는다 |
| `lecture_unit`                                  | 그 분반이 열린 트랙과, 트랙마다 다른 이수구분·학년·학점                                                                                                 |
| `timetable`, `timetable_lecture`                | 학생의 학기별 시간표와 직접 담은 분반. 종정시에서 읽은 수강 과목을 저절로 옮겨 넣지 않는다                                                              |
| `shared_roadmap`                                | 학생이 공개한 선배 로드맵. 학생당 1행. 공개 설정, 진로와 한마디(`career`), 공개 내용(학기별 항목)                                                       |
| `roadmap_save`                                  | 선배 로드맵 저장함 (학번, 로드맵 번호, 저장한 때)                                                                                                       |
| `roadmap_like`                                  | 선배 로드맵 좋아요                                                                                                                                      |
| `community_post`                                | 커뮤니티 글. 신고된 글은 지워도 30일 동안 숨겨 둔다. 익명으로 쓴 글은 `anonymous`가 켜져 있다                                                           |
| `community_profile`                             | 커뮤니티 닉네임과 프로필 사진. 처음 로그인할 때 "근엄한 날치"처럼 지어 주고, 첫 변경은 바로, 그 뒤로는 30일에 한 번 바꾼다. 사진이 없으면 상상부기      |
| `community_photo`                               | 글에 붙인 사진의 이름과 순서. 파일은 Object Storage에 있다                                                                                              |
| `community_comment`                             | 댓글과 답글. 익명으로 달 수 있고, 내가 익명으로 쓴 글에는 늘 익명으로 단다                                                                              |
| `community_post_like`, `community_comment_like` | 좋아요                                                                                                                                                  |
| `community_post_bookmark`                       | 글 북마크 (학번, 글 번호, 북마크한 때). 본인만 보고, 인기글에는 세지 않는다                                                                             |
| `community_report`                              | 신고. 신고한 때의 글 내용을 함께 남긴다. 숨긴 글을 30일 뒤에 정말로 지울 때 내용은 비운다                                                               |
| `chat_room`                                     | 1:1 채팅방. 로드맵을 공개한 선배와 말을 건 후배의 짝마다 하나. 누가 어디까지 읽었는지, 나갔는지, 차단했는지도 여기에 있다                               |
| `chat_message`                                  | 채팅 메시지. 둘 다 나간 방의 메시지는 지운다                                                                                                            |
| `chat_report`                                   | 채팅 신고. 신고한 때의 최근 대화를 함께 남긴다                                                                                                          |
| `job_run`                                       | 정해진 시각에 도는 작업의 실행 기록. 한 회차가 한 번만 돌게 한다                                                                                        |
| `admin_account`, `admin_session`                | 관리자 계정과 로그인한 브라우저. 비밀번호는 scrypt로, 쿠키와 초대 링크의 값은 SHA-256으로 바꿔 둔다                                                     |
| `admin_attempt`                                 | 잇달아 틀린 관리자 로그인. 다섯 번 틀리면 10분 동안 막는다                                                                                              |
| `community_review`                              | 신고를 처리한 기록: 삭제, 이상 없음, 복구와 처리한 관리자. 익명으로 쓴 글은 `anonymous`가 켜져 있다                                                     |
| `standard`, `standard_log`                      | 관리자가 고친 졸업요건·졸업 인증·추천 과목과 그 이력. 없으면 `data/catalog`의 파일 값을 쓴다. `version`은 저장할 때마다 1씩 는다                        |

탈퇴하면 학생 행을 지우고, 외래 키로 이어진 행이 함께 지워진다 (`app/withdraw.py`). 남의 답글이 달린 댓글의 자리는 `student`의 빈 행 `withdrawn`에 매어 둔다. 개인정보가 없고 이 값으로 로그인할 수 없다. 학번을 담는 테이블을 새로 만들면 `tests/test_withdraw.py`가 지워지는지 확인한다. 데모 학생(학번이 "demo"로 시작한다)은 최근 500명까지, 길어도 7일만 두고 같은 방법으로 지운다.

- 이름, 이수 과목, 성적, 비교과 포인트는 DB에 없다. 로그인할 때 종정시에서 읽어 로그인해 있는 동안 Redis에만 둔다 (`coursefit-be/app/sessions.py`). 비밀번호도 저장하지 않는다.
- 예외는 학생이 공개 설정에서 직접 켠 선배 로드맵(`shared_roadmap`)이다. 과목 이름·이수구분·학점을 담고, 성적은 "과목별 성적"을 켰을 때만 담는다. 이름과 학번은 담지 않는다. 공개를 끄면 비운다.
- 기준 데이터(편성표, 졸업 기준, 연계트랙, 문항)는 DB가 아니라 `coursefit-be/data/catalog`의 파일에 있다. 비교과 프로그램만 파일에서 테이블로 옮겨 담는다 (담아 둔 프로그램과 이어야 해서).
- 관리자가 화면에서 고친 졸업요건, 졸업 인증, 추천 과목만 `standard`에 있고, 파일의 값 위에 얹어 쓴다 (`app/standards.py`). 고치지 않은 것은 파일을 바꾸면 그대로 따라간다.
- 졸업요건 판정 결과는 저장하지 않는다. 들은 과목과 기준표로 요청마다 다시 계산한다.
- 마이그레이션 도구는 아직 없다. 칼럼을 바꾸면 개발 DB를 초기화하거나 직접 `ALTER TABLE`을 한다.

## 개설 강의

- 이상하면 넣지 않고 이전 데이터를 그대로 둔다 (`app/lectures.py`의 `check`, `verify`). 넣지 않는 경우는 이렇다.
  - 강의가 없거나, 분반이 이전보다 10% 넘게 줄었거나, 읽지 못한 분반이 1%를 넘을 때
  - 강의가 있던 전공이 0개가 됐거나 목록에서 사라졌을 때. 원래 0개인 전공은 괜찮다
  - 전공마다 받은 줄 수가 저장한 줄 수와 읽지 못한 줄 수의 합과 다를 때
  - 응답에 있던 칸이 없어졌을 때
  - 학교는 값을 줬는데 저장한 값이 비었을 때. 하나라도 있으면 넣지 않는다
  - 시간이나 교수가 있던 분반 가운데 1% 넘게 비었을 때. 현장실습처럼 원래 시간이 없는 강의가 있어, 조금 비는 것은 막지 않는다
- 한 전공의 강의가 5개 이상이면서 20% 이상 줄면 넣되 알린다.
- 학기를 처음 넣을 때는 비교할 직전 수집이 없다. 전공과 분반 개수를 알림으로 보내니, 학교 화면과 맞는지 한 번 본다.
- 한 학기는 한 번에 바뀐다. 읽지 못한 분반은 이전 값으로 남는다.
- 운영에서는 CronJob `lecture-collect`가 매일 04:30, 05:30, 06:30에 `python -m app.collect lectures`를 돌린다 (`coursefit-be/deploy/k8s/62-collect-lectures.yaml`). 1~6월에는 그해 1학기, 7~12월에는 2학기를 받는다. 전공 약 110개를 2초 간격으로 받아 4분쯤 걸린다. 시각을 바꾸려면 CronJob의 `schedule`과 `scheduler.py`의 `LECTURES`를 같이 고친다.
- 하루에 한 번만 성공하면 된다. 그날 이미 성공했으면 다음 회차는 학교에 요청하지 않고 끝낸다. 학교가 요청을 막았으면(`blocked`) 그날은 다시 하지 않는다.
- Sentry 알림은 세 번 모두 실패했을 때 한 번, 학교가 막았을 때 바로 보낸다. 회차마다의 이유는 `job_run`의 `detail`에 있다.
- 아직 나오지 않은 학기는 실패로 치지 않는다. 받다가 하나라도 실패하거나 학교가 요청을 막으면 넣지 않는다.
- 전공이 정말 없어졌거나 폐강이 많아서 막힌 것이면, 학교 화면에서 확인한 뒤 한 번 돌린다. 직전 수집과 비교해 막는 것만 건너뛴다.
  `kubectl -n coursefit exec deploy/backend -- python -c "from app.scheduler import update_lectures; print(update_lectures(confirmed=True))"`
- 로컬에서는 저절로 돌지 않는다. 한 학기를 파일로 받아 DB와 비교하려면 `scripts/crawl_lectures.py`를 쓴다 (DB는 고치지 않는다).
- 실행 기록은 `job_run`에 `lectures`라는 이름으로 남는다.
- 파일로 받아 둔 강의시간표는 이렇게 넣는다. 학교 사이트에는 가지 않는다.

```bash
cd coursefit-be && uv run python scripts/import_lectures.py <hsuinfo-2026-2.json>
```

## 커뮤니티

- 사진은 올릴 때 긴 변 1600px의 WebP로 바꾸고 위치 정보를 지운다 (`coursefit-be/app/images.py`). 원본은 남기지 않는다.
- 사진 파일은 로컬에서는 `coursefit-be/uploads`에, 운영에서는 OCI Object Storage 버킷에 둔다 (`app/photos.py`). `PHOTO_BUCKET`이 있으면 버킷을 쓴다.
- 쓰지 않는 사진은 `python -m app.clean_photos`가 지운다. 운영에서는 CronJob이 하루 한 번 돌린다.
- 인기글은 매일 오전 10시(한국 시간)에 바뀐다. 7일 안에 쓴 글 중 그때까지 다른 학생의 좋아요를 5개 이상 받은 것을 셋까지 보여준다. 따로 저장하거나 예약해 돌리지 않고, 좋아요를 누른 시각으로 계산한다.
- 신고는 관리자 화면의 "신고"에서 처리한다 (`app/moderation.py`). 삭제하면 숨기기만 하고, 30일 안에는 복구할 수 있다. 30일이 지나면 쓰지 않는 사진을 지우는 작업이 정말로 지운다.

## 관리자

주소는 `/admin`이다. 계정은 이메일로 만들고 비밀번호는 본인이 링크를 열어 정한다. 메일은 보내지 않는다. 맨 처음 전체 관리자는 명령으로 만들고 그 뒤로는 화면의 "관리자 계정"에서 초대한다.

```bash
cd coursefit-be && uv run python -m app.create_admin <이메일>
```

운영에서는 백엔드 파드 안에서 돌린다. `--base`에 앱 주소를 주면 그대로 열 수 있는 링크가 나온다.
`kubectl -n coursefit exec deploy/backend -- python -m app.create_admin <이메일> --base https://<앱 주소>`

- 운영에는 전체 관리자 계정 하나만 둔다 (2026-12-24 결정). 아이디는 `admin`이고 비밀번호는 무작위 hex로 정한다. 명령을 돌린 화면에 한 번만 보이고, 잊었으면 같은 명령을 다시 돌려 새로 정한다.
  `kubectl -n coursefit exec deploy/backend -- python -m app.create_admin admin --hex`
- 링크는 7일 안에 한 번만 쓸 수 있다. 비밀번호를 잊었을 때도 새 링크를 만든다 (이미 있는 계정에 같은 명령을 돌리거나 화면에서 "새 링크 만들기"를 누른다).
- 비어 있는 추천 과목과 졸업 인증은 배포한 뒤에 한 번 채운다. 옵션 없이 돌리면 무엇을 넣을지 보여주기만 하고, `--apply`를 붙이면 넣는다. 여러 번 돌려도 관리자가 저장한 것은 그대로다.
  `kubectl -n coursefit exec deploy/backend -- python -m app.seed_standards`
- 관리자 테이블은 모두 새로 생긴 것이라 기존 테이블에는 `ALTER TABLE`이 필요 없다. 백엔드가 뜰 때 만들어진다.
- 로컬에서 화면을 채워 보려면 가상 학생·신고·관리자 계정을 넣는다. 지울 때는 `--remove`를 붙인다.

```bash
cd coursefit-be && uv run python scripts/seed_admin_demo.py
```

## 채팅

- 메시지는 `chat_message`에 저장하고, 상대의 화면에는 웹소켓(WebSocket)으로 바로 보낸다. 백엔드가 여러 개 떠 있으면 상대가 다른 백엔드에 붙어 있을 수 있어서 Redis로 서로 알린다 (`app/hub.py`). Redis에는 지나가기만 하고 저장하지 않는다. 화면이 놓친 것은 다시 연결될 때 DB에서 받는다.
- 한쪽이 나가면 그 학생에게만 지난 메시지를 가린다. 둘 다 나간 메시지는 바로 지운다.
- 탈퇴하면 그 학생의 채팅방과 메시지를 모두 지운다. 그 학생이 신고당한 기록에서는 학번과 대화를 지우고 까닭과 때만 남긴다.
- 백엔드가 뜰 때 없는 테이블을 만들므로, 이미 쓰던 DB도 따로 손댈 것이 없다.
- 신고는 아직 볼 화면이 없다. 아래로 본다.

```bash
docker exec coursefit-db psql -U coursefit -d coursefit -c "select created_at, room_id, reason, detail, snapshot from chat_report order by id desc limit 20"
```

## 초기화

온보딩 상태는 백엔드를 다시 켜도 남는다. 처음으로 돌리려면 둘 중 하나를 쓴다.

```bash
cd coursefit-be && uv run python scripts/reset_db.py
```

```bash
docker compose down -v && docker compose up -d --wait db
```

두 번째 방법은 컨테이너와 볼륨을 새로 만든다. 그 뒤 백엔드를 다시 켜야 테이블이 만들어진다. 어느 쪽이든 학생 행까지 지워지므로 다시 로그인해야 한다.

## 비교과 프로그램 갱신

비교과 프로그램은 백엔드가 켜져 있는 동안 학교 사이트에서 스스로 수집해 `program` 테이블에 넣는다.
수집 결과를 파일로 저장소에 두지 않는다 (학교 사이트의 내용을 공개 저장소에 다시 올리지 않으려고, 그리고 배포할 때마다
옛 파일이 DB를 덮어쓰지 않게 하려고).

**지금 바로 한 번 수집하기** (예약을 기다리지 않을 때. `job_run` 기록과 상관없이 돈다)

```bash
cd coursefit-be && uv run python -c "from app.scheduler import update_programs; print(update_programs())"
```

어느 DB에 넣을지는 백엔드와 같이 `.env`나 `DATABASE_URL`로 정한다. 쿠버네티스에서는 백엔드 파드 안에서 돌린다:
`kubectl -n coursefit exec deploy/backend -- python -c "from app.scheduler import update_programs; print(update_programs())"`

파싱만 손으로 확인하려면 `uv run scripts/crawl_programs.py --approved --out /tmp/programs.json`을 쓴다. DB는 건드리지 않는다.

**예약 실행**은 `coursefit-be/app/scheduler.py`가 맡는다. 따로 걸어 둘 예약 작업(cron)이 없어도 된다.
**운영(쿠버네티스)에서는** 이것을 끄고(`PROGRAM_SCHEDULE=off`) CronJob `program-collect`가 같은 시각에 `python -m app.collect`를 돌린다
(`coursefit-be/deploy/k8s/60-collect.yaml`). 운영에서 시각을 바꾸려면 CronJob의 `schedule`과 `scheduler.py`의 `DEFAULT_SCHEDULE`을 같이 고친다.
새로 만든 DB는 위의 "지금 바로 한 번 수집하기"로 채운다.

- 기본은 매일 05:00과 12:00(한국 시간)이다. `PROGRAM_SCHEDULE=06:00,13:00`처럼 바꾸고, `off`로 끈다.
- 꺼져 있던 동안 지나간 회차는 켜질 때 가장 최근 것 하나만 따라잡는다. 그래서 가끔만 켜는 로컬에서도 켤 때 한 번 갱신되고, 새로 만든 DB도 백엔드가 뜨고 1~2분 안에 채워진다.
- 한 회차는 한 번만 돈다. 실행 기록을 `job_run` 테이블에 남기고, 백엔드가 여러 개 떠 있거나 다시 켜져도 이 기록으로 겹치지 않게 한다.
- 실패해도 백엔드는 계속 돈다. 실패 이유는 `job_run`의 `detail`에 남고, 다음 회차에 다시 시도한다.
- 이 방식은 파일을 쓰지 않고 DB에 바로 넣는다. 이미 읽은 프로그램의 상세 화면은 DB에 있는 값을 그대로 쓴다.
- 넣은 뒤에는 운영이 끝난 지 180일이 지난 프로그램을 지운다. 누군가 담아 둔 것과 끝나는 날을 모르는 것은 남긴다. 지운 건수는 `job_run`의 `detail`에 남는다.

최근 실행 기록은 이렇게 본다.

```bash
docker exec coursefit-db psql -U coursefit -d coursefit -c "select slot, status, detail from job_run order by slot desc limit 5"
```

## 테스트

백엔드 테스트는 PostgreSQL에서만 돈다 (`coursefit-be/tests/conftest.py`). 기본은 로컬 Docker의 `coursefit_test` 데이터베이스이고, 계정은 `.env`에서 읽는다. 이 데이터베이스는 `coursefit-db` 볼륨을 처음 만들 때 `docker/initdb/01-test-db.sql`이 만든다.

```bash
docker compose up -d db
cd coursefit-be && uv run pytest
```

- 테스트는 매번 모든 테이블을 지우고 다시 만든다. 그래서 이름이 `_test`로 끝나는 데이터베이스가 아니면 시작하지 않고 멈춘다.
- PostgreSQL에 붙지 못하면 띄우라는 안내를 내고 멈춘다.
- 다른 곳의 테스트 DB를 쓰려면 `TEST_DATABASE_URL`을 준다. 백엔드 CI는 이 값으로 PostgreSQL 서비스 컨테이너에서 테스트한다.
