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

| 테이블                                          | 내용                                                                                                                                               |
| ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `student`                                       | 학번, 소속, 입학 연도, 학년, 이수 유형과 트랙, 처음 로그인한 때                                                                                    |
| `onboarding`                                    | 학생당 1행. 갈래, 동의, 완료 시각, 단계에서 답한 내용(JSON)                                                                                        |
| `roadmap`                                       | 온보딩을 마치며 만든 로드맵 (탐색 로드맵 여러 개 또는 확정 로드맵 1개)                                                                             |
| `program`                                       | 비교과 프로그램. 백엔드의 예약 수집이 스마트자기관리시스템에서 읽어 넣는다                                                                         |
| `saved_program`                                 | 학생이 담아 둔 비교과 프로그램 (학번, 프로그램 번호)                                                                                               |
| `shared_roadmap`                                | 학생이 공개한 선배 로드맵. 학생당 1행. 공개 설정과 공개 내용(학기별 항목)                                                                          |
| `roadmap_save`                                  | 선배 로드맵 저장함 (학번, 로드맵 번호, 저장한 때)                                                                                                  |
| `roadmap_like`                                  | 선배 로드맵 좋아요                                                                                                                                 |
| `community_post`                                | 커뮤니티 글. 신고된 글은 지워도 30일 동안 숨겨 둔다. 익명으로 쓴 글은 `anonymous`가 켜져 있다                                                      |
| `community_profile`                             | 커뮤니티 닉네임과 프로필 사진. 처음 로그인할 때 "근엄한 날치"처럼 지어 주고, 첫 변경은 바로, 그 뒤로는 30일에 한 번 바꾼다. 사진이 없으면 상상부기 |
| `community_photo`                               | 글에 붙인 사진의 이름과 순서. 파일은 Object Storage에 있다                                                                                         |
| `community_comment`                             | 댓글과 답글. 익명으로 달 수 있고, 내가 익명으로 쓴 글에는 늘 익명으로 단다                                                                         |
| `community_post_like`, `community_comment_like` | 좋아요                                                                                                                                             |
| `community_report`                              | 신고. 신고한 때의 글 내용을 함께 남긴다                                                                                                            |
| `job_run`                                       | 정해진 시각에 도는 작업의 실행 기록. 한 회차가 한 번만 돌게 한다                                                                                   |

- 이름, 이수 과목, 성적, 비교과 포인트는 DB에 없다. 로그인할 때 종정시에서 읽어 로그인해 있는 동안 Redis에만 둔다 (`coursefit-be/app/sessions.py`). 비밀번호도 저장하지 않는다.
- 예외는 학생이 공개 설정에서 직접 켠 선배 로드맵(`shared_roadmap`)이다. 과목 이름·이수구분·학점을 담고, 성적은 "과목별 성적"을 켰을 때만 담는다. 이름과 학번은 담지 않는다. 공개를 끄면 비운다.
- 기준 데이터(편성표, 졸업 기준, 연계트랙, 문항)는 DB가 아니라 `coursefit-be/data/catalog`의 파일에 있다. 비교과 프로그램만 파일에서 테이블로 옮겨 담는다 (담아 둔 프로그램과 이어야 해서).
- 졸업요건 판정 결과는 저장하지 않는다. 들은 과목과 기준표로 요청마다 다시 계산한다.
- 마이그레이션 도구는 아직 없다. 칼럼을 바꾸면 개발 DB를 초기화하거나 직접 `ALTER TABLE`을 한다.

## 커뮤니티

- 사진은 올릴 때 긴 변 1600px의 WebP로 바꾸고 위치 정보를 지운다 (`coursefit-be/app/images.py`). 원본은 남기지 않는다.
- 사진 파일은 로컬에서는 `coursefit-be/uploads`에, 운영에서는 OCI Object Storage 버킷에 둔다 (`app/photos.py`). `PHOTO_BUCKET`이 있으면 버킷을 쓴다.
- 쓰지 않는 사진은 `python -m app.clean_photos`가 지운다. 운영에서는 CronJob이 하루 한 번 돌린다.
- 인기글은 매일 오전 10시(한국 시간)에 바뀐다. 7일 안에 쓴 글 중 그때까지 다른 학생의 좋아요를 5개 이상 받은 것을 셋까지 보여준다. 따로 저장하거나 예약해 돌리지 않고, 좋아요를 누른 시각으로 계산한다.
- 신고는 아직 볼 화면이 없다. 아래로 본다.

```bash
docker exec coursefit-db psql -U coursefit -d coursefit -c "select created_at, kind, target_id, reason, detail, snapshot from community_report order by id desc limit 20"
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
