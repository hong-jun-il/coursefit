# 데이터베이스

PostgreSQL은 Docker로만 관리한다 (`docker-compose.yml`, 컨테이너 `coursefit-db`, 포트 5432, 데이터는 `coursefit-db` 볼륨).
계정과 비밀번호는 로컬 개발 전용 값이고, 다른 DB에 붙을 때는 `DATABASE_URL` 환경 변수로 바꾼다 (`coursefit-be/.env.example` 참고).

```bash
docker compose up -d db
```

| 데이터베이스     | 쓰임                                                                              |
| ---------------- | --------------------------------------------------------------------------------- |
| `coursefit`      | 개발. 백엔드가 시작할 때 테이블이 없으면 만들고, 학생이 없으면 시드 학생을 넣는다 |
| `coursefit_test` | 테스트를 PostgreSQL에서 돌릴 때 (`TEST_DATABASE_URL`)                             |

## 테이블

정의는 `coursefit-be/app/db.py`에 있다 (SQLAlchemy Core).

| 테이블         | 내용                                                                   |
| -------------- | ---------------------------------------------------------------------- |
| `student`      | 학번, 소속, 주야, 학년·학기, 이수 유형과 트랙, 비교과, 졸업 인증       |
| `taken_course` | 들은 과목 (이수구분, 귀속 트랙, 성적, 수강 학기, 상태)                 |
| `onboarding`   | 학생당 1행. 갈래, 동의, 완료 시각, 단계에서 답한 내용(JSON)            |
| `roadmap`      | 온보딩을 마치며 만든 로드맵 (탐색 로드맵 여러 개 또는 확정 로드맵 1개) |

- 기준 데이터(편성표, 졸업 기준, 연계트랙, 문항)는 DB가 아니라 `coursefit-be/data/catalog`의 파일에 있다.
- 졸업요건 판정 결과는 저장하지 않는다. 들은 과목과 기준표로 요청마다 다시 계산한다.
- 마이그레이션 도구는 아직 없다. 칼럼을 바꾸면 개발 DB를 초기화하거나 직접 `ALTER TABLE`을 한다.

## 초기화

온보딩 상태는 백엔드를 다시 켜도 남는다. 처음으로 돌리려면 둘 중 하나를 쓴다.

```bash
cd coursefit-be && uv run python scripts/reset_db.py
```

```bash
docker compose down -v && docker compose up -d --wait db
```

두 번째 방법은 컨테이너와 볼륨을 새로 만든다. 그 뒤 백엔드를 다시 켜야 시드가 들어간다.

## 테스트

백엔드 테스트는 기본으로 메모리 SQLite에서 돌아서 Docker 없이도 된다 (`coursefit-be/tests/conftest.py`). PostgreSQL에서 돌리려면 `TEST_DATABASE_URL`을 준다.

```bash
cd coursefit-be && TEST_DATABASE_URL=postgresql+psycopg://coursefit:coursefit@localhost:5432/coursefit_test uv run pytest
```

백엔드 CI는 PostgreSQL 서비스 컨테이너에서 테스트한다.
