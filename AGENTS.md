# CourseFit 작업 안내

이 저장소에서 작업하는 사람과 AI 에이전트가 함께 보는 문서다. Claude Code는 `CLAUDE.md`를 거쳐 이 파일을 읽는다.

한성대학교 진로 로드맵 웹앱이다. 졸업요건을 규칙으로 판정하고 남은 학기의 로드맵을 만든다.

| 위치           | 내용                               | 더 읽을 것                                       |
| -------------- | ---------------------------------- | ------------------------------------------------ |
| `coursefit-fe` | Next.js 16, React 19, Tailwind 4   | [coursefit-fe/AGENTS.md](coursefit-fe/AGENTS.md) |
| `coursefit-be` | FastAPI, SQLAlchemy Core, uv       | [coursefit-be/AGENTS.md](coursefit-be/AGENTS.md) |
| `docs`         | 데이터베이스, 판정·추천 규칙, 규칙 | [docs](docs)                                     |

프런트나 백엔드 코드를 고치기 전에 그 폴더의 `AGENTS.md`를 먼저 읽는다.

## 지킬 것

- **확인하지 못한 것은 채우지 않는다.** 학사 규정, 졸업 기준, 편성표는 학교 자료에서 확인한 것만 쓴다. 자료에 없으면 비워 두고 알린다. 가정을 둬야 하면 [docs/domain-rules.md](docs/domain-rules.md)의 "아직 가정으로 둔 것"에 적는다.
- **화면에 개발 사정을 쓰지 않는다.** "확인 필요", "아직 자료가 없어요", "임시값" 같은 내부 메모는 화면에 넣지 않고 문서에 둔다.
- **화면은 Claude Design 시안을 따른다.** 화면 순서, 문구, 구성을 시안과 같게 만든다. 데이터가 없어 시안대로 할 수 없는 부분은 지어내지 말고 빼고, 무엇을 뺐는지 알린다.
- **AI 없이 규칙으로 판정한다.** 졸업요건, 갈래, 추천은 `coursefit-be/app/rules`의 순수 함수로 계산한다.
- **비밀번호와 키를 저장소에 적지 않는다.** DB 계정 같은 값은 `.env`에 두고 코드와 설정 파일은 환경 변수에서 읽는다. 저장소에는 값이 빈 `.env.example`만 올린다.
- **실제 학생 정보를 넣지 않는다.** 이름, 학번, 성적 같은 실제 정보는 코드, 테스트, 커밋 어디에도 넣지 않는다. 테스트의 학생은 모두 가상이다.
- **여러 화면에 걸쳐 그대로 있어야 하는 것은 레이아웃에 둔다.** 하단 네브바는 최상위 레이아웃에 있어 모든 화면에 항상 나오고(로그인 전인 온보딩만 빼고), 온보딩 헤더는 온보딩 레이아웃에 있다. 페이지마다 다시 그리지 않는다.

## 실행과 검사

```bash
cp .env.example .env   # 처음 한 번. POSTGRES_PASSWORD, REDIS_PASSWORD를 적고 JONGJEONGSI_LOGIN=on을 적는다
docker compose up -d db redis
cd coursefit-be && uv sync && uv run uvicorn app.main:app --reload --port 8000
cd coursefit-fe && npm install && npm run dev
```

고친 뒤에는 고친 영역의 검사를 돌린다.

```bash
cd coursefit-fe && npm run check
cd coursefit-be && uv run ruff check . && uv run ruff format --check . && uv run mypy app && uv run pytest
```

로그인은 종합정보시스템 계정으로만 된다. 계정의 비밀번호는 본인이 직접 넣고, 문서나 대화에 옮겨 적지 않는다.

## 커밋과 브랜치

- 커밋과 푸시는 요청받았을 때만 한다.
- 브랜치는 `main` 하나다 (트렁크 기반). 작업 브랜치는 `main`에서 만들고, `main`에 머지하면 배포된다.
- 커밋 메시지는 `<접두어>(<fe|be|repo>): <한국어 요약>`이고, 한 커밋은 한 영역만 담는다. 자세한 규칙은 [docs/conventions.md](docs/conventions.md)에 있다.
- PR은 스쿼시 머지로 합친다. PR 제목도 커밋 메시지 규칙으로 쓴다.
- 내가 만들지 않은 파일(다른 작업에서 생긴 미추적 파일)은 커밋에 넣지 않는다.
