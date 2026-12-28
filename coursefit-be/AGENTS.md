# coursefit-be 작업 안내

FastAPI 백엔드. 저장소 공통 규칙은 [../AGENTS.md](../AGENTS.md)에 있다.

## 구조

```
coursefit-be
├─ app/rules/        규칙 엔진 (순수 함수): graduation, flow, interest, draft, progress, settle(지난 계획 정리: 들은 과목과 못 들은 과목), programs, roadmap, plan_edit(학기에 담기, 학기 추가·삭제), credit_cap(학기 최대 학점), timetable(시간표: 겹침, 주야 교차 표시, 불러올 분반 고르기), timetable_recommend(시간표 추천: CP-SAT으로 푼다), certification(트랙 졸업 인증), recognition(학점 인정 과정·K-MOOC), micro_degree(MD), 관리자 화면의 standards(고치는 기준의 모양과 달라진 것), course_plan(추천 과목), demand(수강 수요), stats(학생 통계)
├─ app/api/          FastAPI 라우트와 화면용 데이터 조립 (routes, deps, views: 온보딩 단계, home: 홈, timetable: 시간표와 강의 찾기, timetable_recommend: 시간표 추천)
├─ app/api/admin/    관리자 화면의 라우트: auth, accounts, reports, standards(졸업요건), curriculum(교육과정), demand(수강 수요), stats(학생 통계), jobs(자동 작업). 주소는 모두 /api/admin 아래다
├─ app/catalog.py    기준 데이터 읽기
├─ app/standards.py  관리자가 고친 기준을 DB에 두고 기준 데이터에 얹기 (작성 중, 적용, 이력)
├─ app/admin.py      관리자 계정과 로그인: 역할, 비밀번호, 초대 링크, 세션
├─ app/create_admin.py  관리자 계정을 만드는 명령 (맨 처음의 전체 관리자)
├─ app/moderation.py 신고 처리: 삭제, 이상 없음, 방금 한 처리 되돌리기, 복구
├─ app/people.py     관리자 화면이 세는 학생 (탈퇴한 자리와 데모 학생은 뺀다)
├─ app/xlsx.py       엑셀 파일 만들기 (라이브러리 없이)
├─ app/notices.py    학교 홈페이지 공지 게시판 읽기 (10분 캐시)
├─ app/kmooc.py      K-MOOC 강좌정보 API 읽기 (하루 캐시, KMOOC_API_KEY가 있을 때만)
├─ app/lectures_crawl.py  종정시의 공개 강의시간표 받기 (로그인 없이, 2초 간격. 막히면 멈춘다)
├─ app/lectures.py   강의시간표에서 받은 값을 분반과 시간으로 바꾸고, 빠진 것이 없는지 전공마다 개수를 세어 DB에 넣어도 되는지 검사 (파일로 넣기: scripts/import_lectures.py)
├─ app/programs_crawl.py  스마트자기관리시스템의 비교과 프로그램 읽기
├─ app/jongjeongsi.py  종합정보시스템에 학생 계정으로 로그인해 학적·이수내역 읽기 (로그인할 때 쓴다. `scripts/check_jongjeongsi.py`로 따로 확인할 수 있다)
├─ app/demo.py      데모 로그인: 종정시 계정 없이 가상 학생(data/demo/students.json)으로 둘러보기. DEMO_LOGIN=on일 때만 열린다. 데모 학생이 남긴 것을 누구에게 보일지(visible)도 여기서 정한다
├─ app/sessions.py   종정시로 로그인한 학생의 데이터를 로그인해 있는 동안만 Redis에 둔다 (설정이 없으면 메모리)
├─ app/scheduler.py  정해진 시각에 비교과와 개설 강의를 수집해 DB에 넣는다 (강의는 운영의 CronJob만 돌린다. 실패하면 하루 세 번까지 시도)
├─ app/monitoring.py 에러와 수집 실패를 Sentry로 알리기 (SENTRY_DSN이 있을 때만. 에러 메시지는 가리고, 직접 쓴 알림 `alert`만 내용을 보낸다)
├─ app/community.py  커뮤니티의 글·댓글·사진·신고를 DB에서 읽고 쓰기 (화면용 API는 app/api/community.py)
├─ app/chat.py       1:1 채팅의 방·메시지·차단·신고를 DB에서 읽고 쓰기 (화면용 API와 웹소켓은 app/api/chat.py)
├─ app/hub.py        열려 있는 화면(웹소켓)에 소식 보내기. 백엔드가 여러 개면 Redis로 서로 알린다
├─ app/nicknames.py  처음 로그인한 학생에게 줄 커뮤니티 닉네임 ("근엄한 날치"처럼 형용사 + 동물·생선)
├─ app/images.py     올린 사진을 작은 WebP로 바꾸기 (위치 정보 삭제)
├─ app/withdraw.py   탈퇴: 학생의 데이터를 모두 지우기 (DB, 사진 파일, 세션). 오래된 데모 학생도 같은 방법으로 지운다
├─ app/photos.py     사진 파일을 두는 곳 (로컬 폴더 또는 OCI Object Storage)
├─ app/clean_photos.py  쓰지 않는 사진 지우기
├─ app/models.py     학생 쪽 데이터 모델 (pydantic)
├─ app/config.py     백엔드 운영 설정 읽기 (deploy/k8s의 backend-config ConfigMap과 맞춘다)
├─ app/db.py         DB 연결과 테이블 정의 (SQLAlchemy Core)
├─ app/store.py      학생 쪽 상태 읽기·쓰기 (PostgreSQL)
├─ data/catalog/     기준 데이터: 편성표, 졸업 기준, 연계트랙, 주야 구분, 문항
├─ scripts/          기준 데이터와 테스트용 가상 학생을 다시 만들고, 개발 DB를 초기화하고, 비교과를 수집해 DB에 반영하고, DBML을 내보내고, 시간표 추천을 여러 트랙의 가상 학생으로 돌려 보는(eval_timetable_recommend.py) 스크립트
└─ tests/            규칙 테스트(test_rules)와 갈래별 API 테스트(test_api). 가상 학생은 tests/fixtures/students.json에 있고 tests/students.py로 쓴다
```

## 규칙

- **규칙은 순수 함수로 둔다.** `app/rules`의 함수는 학생과 기준 데이터를 받아 결과를 돌려주기만 한다. DB나 요청을 직접 만지지 않는다.
- **판정 결과는 저장하지 않는다.** 졸업요건, 단계 완료 여부, 추천은 요청마다 다시 계산한다. 저장하는 것은 학생이 답한 내용과 만든 로드맵뿐이다.
- **화면 하나가 API 하나만 부르게 한다.** 화면에 필요한 데이터는 `app/api/views.py`(온보딩 단계)와 `app/api/home.py`(홈)에서 묶어서 준다. 숫자는 서버가 주고, 문구는 프런트가 만든다. 예외는 두 가지다: 바깥 사이트에 기대는 데이터(공지사항)는 그쪽이 안 될 때 화면 전체가 막히지 않도록 따로 두고, 여러 화면이 함께 쓰는 목록(비교과)도 따로 둔다.
- **바깥 사이트를 읽을 때는 조심한다.** robots.txt가 허용하는 주소만 읽고, 결과를 캐시해 같은 요청을 반복하지 않는다. 테스트에서는 네트워크를 쓰지 않고 저장해 둔 HTML로 파싱만 확인한다.
- **웹소켓으로 온 소식은 놓칠 수 있다.** 원본은 DB에 두고, 화면은 다시 연결될 때 처음부터 다시 받는다. 웹소켓 코드(`app/api/chat.py`)에서 DB나 Redis를 쓸 때는 이벤트 루프가 멈추지 않게 전용 스레드(`_work`)로 넘긴다.
- **라우트는 읽고, 고치고, 저장한다.** 요청마다 `store`에서 학생과 온보딩 상태를 읽고, 고친 뒤 `store.save`나 `store.complete`로 되돌려 쓴다. 백엔드가 메모리에 들고 있는 상태는 없다 (열려 있는 웹소켓만 `app/hub.py`가 쥐고 있다). 종정시에서 읽은 이수내역은 성적을 DB에 넣지 않으려고 Redis에 둔다 (`app/sessions.py`). Redis는 디스크에 쓰지 않게 띄운다. Redis 설정이 없을 때만(테스트 포함) 백엔드 메모리에 둔다.
- **기준 데이터는 파일에 있다.** `data/catalog`의 JSON을 `Catalog`가 읽는다. `units`, `curriculum`, `careers`, `linked`는 `scripts/build_catalog.py`가 만들고, 나머지는 손으로 관리한다. 학교 자료에서 온 값에는 출처를 같이 적는다.
- **요청에서 쓰는 기준 데이터는 `CatalogDep`으로 받는다** (`app/standards.py`의 `current_catalog`). 관리자가 고친 기준이 얹혀 있다. `get_catalog()`는 파일의 값만 준다. 졸업요건을 읽을 때는 `catalog.rules`가 아니라 학번을 주는 `catalog.rules_for(cohort)`를 쓴다.
- **관리자 라우트는 메뉴마다 막는다** (`app/api/admin/deps.py`의 `allow("메뉴")`). 단과대 관리자가 볼 트랙은 `own_unit`으로 확인한다. 학생의 학번은 관리자에게도 보내지 않는다. 통계에서 5명이 안 되는 수는 비워서 준다 (`app/rules/stats.py`). 기준을 고치는 요청은 화면이 읽은 `version`을 받아, 그 뒤에 저장한 관리자가 있으면 409를 준다 (`app/standards.py`).
- **`X-Student-Id` 헤더로 학생을 찾는다** (`app/api/deps.py`의 `current_student`). 로그인할 때 받은 세션 토큰을 보내고, 학번만으로는 들어올 수 없다. 로그인은 종정시 계정으로 된다. 예외로 DEMO_LOGIN=on이면 `POST /api/auth/demo`로 가상 학생(누를 때마다 새 "demo…" 학번)이 들어올 수 있다. 로컬에서 데모를 볼 때는 `scripts/mock_seniors.py`, `scripts/seed_demo.py`로 선배 로드맵과 커뮤니티 글을 넣고, 관리자 화면을 볼 때는 `scripts/seed_admin_demo.py`를 돌린다. 관리자는 쿠키로 들어온다 (`app/api/admin/deps.py`의 `current_admin`). 테스트는 종정시에 가지 않고 `tests/students.py`의 `sign_in`으로 가상 학생의 세션을 만든다.
- **데모 학생이 남긴 것은 데모 학생에게만 보인다.** 다른 학생이 남긴 것(글, 댓글, 좋아요, 공개한 로드맵, 담은 수)을 읽거나 세는 쿼리에는 `demo.visible(남긴 학생의 열, 보는 학생의 학번)`을 붙인다.
- **학생의 이름, 이수 과목, 성적, 포인트는 DB에 넣지 않는다.** 학생 행에는 학번, 소속, 입학 연도, 학년, 트랙, 처음 로그인한 때만 둔다 (`store.upsert_student`). 비밀번호 열은 없다. 비밀번호는 종정시에 보내고 바로 버리며 로그에도 남기지 않는다.
- **테이블을 바꾸면 알린다.** 마이그레이션 도구가 없다. 칼럼을 바꾸면 개발 DB 초기화나 `ALTER TABLE`이 필요하다는 것을 함께 알린다 ([../docs/database.md](../docs/database.md)).

## 검사

```bash
uv run ruff check . && uv run ruff format --check . && uv run mypy app && uv run pytest
```

- 테스트는 PostgreSQL에서만 돈다. 기본은 로컬 Docker의 `coursefit_test` 데이터베이스라서 `docker compose up -d db`를 먼저 띄운다. 다른 곳의 테스트 DB는 `TEST_DATABASE_URL`로 준다. 이름이 `_test`로 끝나지 않는 데이터베이스에서는 돌지 않는다.
- 규칙을 바꾸면 `tests/test_rules.py`에, 단계나 API를 바꾸면 `tests/test_api.py`에 테스트를 더한다.
- 판정과 추천 기준을 바꾸면 [../docs/domain-rules.md](../docs/domain-rules.md)도 함께 고친다.
