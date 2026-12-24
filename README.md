# CourseFit

한성대학교 진로 로드맵 웹앱. 졸업요건을 규칙으로 판정하고, 남은 학기를 채운 로드맵 초안을 만들어 준다.
지금은 온보딩과 홈 화면까지 구현되어 있다. 학생이 만든 온보딩 답과 로드맵은 PostgreSQL에 저장하고, 종정시에서 읽은 이수내역은 로그인해 있는 동안 Redis에만 둔다.

| 폴더                 | 내용                                                          |
| -------------------- | ------------------------------------------------------------- |
| `coursefit-fe`       | Next.js 16 + Tailwind 4. 온보딩과 홈 화면                     |
| `coursefit-be`       | FastAPI. 졸업요건 판정, 갈래·단계, 흥미 탐색, 로드맵 초안, 홈 |
| `docker-compose.yml` | 개발용 PostgreSQL 17, Redis 8                                 |
| `docs`               | 데이터베이스, 판정·추천 규칙, 브랜치와 커밋 규칙              |

## 실행

Docker와 터미널 두 개가 필요하다. 처음 한 번, 저장소 최상위에서 설정 파일을 만들고 DB와 Redis 비밀번호를 정해 적는다.

```bash
cp .env.example .env
```

`.env`의 `POSTGRES_PASSWORD`와 `REDIS_PASSWORD`에 값을 적고 `JONGJEONGSI_LOGIN=on`을 적은 뒤 PostgreSQL과 Redis를 띄운다. `.env`는 저장소에 올라가지 않는다.

```bash
docker compose up -d db redis
```

```bash
cd coursefit-be && uv sync && uv run uvicorn app.main:app --reload --port 8000
```

```bash
cd coursefit-fe && npm install && npm run dev
```

http://localhost:3000 을 열고 종합정보시스템 학번과 비밀번호로 들어간다.

## 종정시 계정으로 로그인

로그인은 종합정보시스템 계정으로만 한다. `.env`에 `JONGJEONGSI_LOGIN=on`이 있어야 받고, 없으면 아무도 로그인할 수 없다. 로그인하면 종합정보시스템에 다녀와 이수내역을 읽어 온다. 읽은 이름·과목·성적은 DB에 넣지 않고 로그인해 있는 동안 Redis에만 둔다. `.env`의 `REDIS_PASSWORD`에 값을 적고 `docker compose up -d redis`로 띄운다. Redis는 디스크에 쓰지 않으므로 컨테이너를 다시 만들면 로그인이 풀린다. `REDIS_PASSWORD`를 비워 두면 백엔드 메모리에 두는데, 그러면 백엔드가 다시 뜰 때마다(코드를 고칠 때마다) 로그인이 풀린다. 종정시는 중복 로그인을 막으므로, 로그인하면 브라우저에 열어 둔 종정시는 로그아웃된다. 자세한 것은 [docs/domain-rules.md](docs/domain-rules.md)의 "종정시에서 불러오기"에 있다.

## 관리자 화면

http://localhost:3000/admin 으로 연다. 학생과 계정이 따로다. 처음에는 관리자를 하나 만들고, 나온 링크를 열어 비밀번호를 정한다.

```bash
cd coursefit-be && uv run python -m app.create_admin <이메일>
```

가상 학생과 신고를 넣어 화면을 채워 보는 법은 [docs/database.md](docs/database.md)의 "관리자"에, 역할과 규칙은 [docs/domain-rules.md](docs/domain-rules.md)의 "관리자 화면"에 있다.

## 테스트용 가상 학생

앱에 가상 학생으로 들어가는 길은 데모(`.env`의 `DEMO_LOGIN=on`)뿐이다. 갈래별 온보딩과 판정은 테스트가 가상 학생으로 확인한다 (`coursefit-be/tests/fixtures/students.json`, 일곱 명). 테스트는 종정시에 가지 않고 세션을 직접 만든다 (`coursefit-be/tests/students.py`). 학생을 바꾸려면 `scripts/build_test_students.py`를 고치고 `uv run python scripts/build_test_students.py`를 돌린다.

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
