# CourseFit

한성대학교 진로 로드맵 웹앱. 졸업요건을 규칙으로 판정하고, 남은 학기를 채운 로드맵 초안을 만들어 준다.
지금은 온보딩과 홈 화면까지 구현되어 있고, 학생 정보와 온보딩 상태는 PostgreSQL에 저장한다.

| 폴더                 | 내용                                                          |
| -------------------- | ------------------------------------------------------------- |
| `coursefit-fe`       | Next.js 16 + Tailwind 4. 온보딩과 홈 화면                     |
| `coursefit-be`       | FastAPI. 졸업요건 판정, 갈래·단계, 흥미 탐색, 로드맵 초안, 홈 |
| `docker-compose.yml` | 개발용 PostgreSQL 17                                          |
| `docs`               | 데이터베이스, 판정·추천 규칙, 브랜치와 커밋 규칙              |

## 실행

Docker와 터미널 두 개가 필요하다. 처음 한 번, 저장소 최상위에서 설정 파일을 만들고 DB 비밀번호를 정해 적는다.

```bash
cp .env.example .env
```

`.env`의 `POSTGRES_PASSWORD`에 값을 적은 뒤 PostgreSQL을 띄운다. `.env`는 저장소에 올라가지 않는다.

```bash
docker compose up -d db
```

```bash
cd coursefit-be && uv sync && uv run uvicorn app.main:app --reload --port 8000
```

```bash
cd coursefit-fe && npm install && npm run dev
```

http://localhost:3000 을 열고 아래 시드 학번으로 들어간다.

## 시드 학생 (개발용)

DB가 비어 있으면 백엔드가 시작할 때 `coursefit-be/data/seed/students.json`의 가상 학생을 넣는다. 로그인 화면에 아래 학번과 시드 비밀번호를 넣으면 된다. 비밀번호는 모든 시드 학생이 같고 `coursefit-be/scripts/build_seed.py`의 `SEED_PASSWORD`에 있다. 실제 학생 정보나 종합정보시스템 계정과는 관계가 없다.

| 학번    | 상황                                                  | 갈래           |
| ------- | ----------------------------------------------------- | -------------- |
| 2171001 | 21학번, 웹공학 × 빅데이터, 4학년                      | 트랙 확정      |
| 2471002 | 24학번, 모바일소프트웨어 × 빅데이터, 3학년 2학기 재학 | 트랙 확정      |
| 2771003 | 사회과학부 신입생                                     | 새내기         |
| 2671004 | 컴퓨터공학부 1학년 수료                               | 1학년 수료     |
| 2771005 | 상상력인재학부 신입생                                 | 상상력인재학부 |
| 2771006 | 예술학부 동양화전공 신입생                            | 학과·전공 소속 |
| 2771007 | 사회과학부 신입생 (야간)                              | 새내기         |

학생을 바꾸려면 `scripts/build_seed.py`를 고치고 `uv run python scripts/build_seed.py`를 돌린 뒤, `scripts/reset_db.py`로 DB에 다시 넣는다.

## 검사

```bash
cd coursefit-fe && npm run check     # lint + typecheck + prettier
cd coursefit-be && uv run ruff check . && uv run mypy app && uv run pytest
```

GitHub에 올리면 `.github/workflows`의 두 워크플로가 같은 검사를 돌린다. 워크플로는 저장소 최상위에만 둘 수 있어서 거기에 있고, `paths`로 영역을 나눈다.

## 문서

| 문서                                             | 내용                                              |
| ------------------------------------------------ | ------------------------------------------------- |
| [AGENTS.md](AGENTS.md)                           | 이 저장소에서 작업할 때 지킬 것 (사람과 AI 공통)  |
| [coursefit-fe/AGENTS.md](coursefit-fe/AGENTS.md) | 프런트엔드 폴더 구조, 규칙, React 모범 사례       |
| [coursefit-be/AGENTS.md](coursefit-be/AGENTS.md) | 백엔드 구조와 규칙                                |
| [docs/database.md](docs/database.md)             | PostgreSQL(Docker), 테이블, 초기화, 테스트 DB     |
| [docs/domain-rules.md](docs/domain-rules.md)     | 갈래와 단계, 트랙 추천 기준, 주야 구분, 가정한 것 |
| [docs/conventions.md](docs/conventions.md)       | 브랜치와 커밋 메시지 규칙                         |
