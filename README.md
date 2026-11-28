# CourseFit

한성대학교 진로 로드맵 웹앱. 졸업요건을 규칙으로 판정하고, 남은 학기를 채운 로드맵 초안을 만들어 준다.
지금은 온보딩까지 구현되어 있고 목데이터로 동작한다.

| 폴더           | 내용                                                      |
| -------------- | --------------------------------------------------------- |
| `coursefit-fe` | Next.js 16 + Tailwind 4. 온보딩 화면                      |
| `coursefit-be` | FastAPI. 졸업요건 판정, 갈래·단계, 흥미 탐색, 로드맵 초안 |

## 실행

터미널 두 개가 필요하다.

```bash
cd coursefit-be && uv sync && uv run uvicorn app.main:app --reload --port 8000
```

```bash
cd coursefit-fe && npm install && npm run dev
```

http://localhost:3000 을 열고 시연용 학번 중 하나를 고른다. 백엔드를 다시 켜면 온보딩 상태가 처음으로 돌아간다.

## 시연용 학번

| 학번    | 상황                                                  | 갈래           |
| ------- | ----------------------------------------------------- | -------------- |
| 2171001 | 21학번, 웹공학 × 빅데이터, 4학년                      | 트랙 확정      |
| 2471002 | 24학번, 모바일소프트웨어 × 빅데이터, 3학년 2학기 재학 | 트랙 확정      |
| 2771003 | 사회과학부 신입생                                     | 새내기         |
| 2671004 | 컴퓨터공학부 1학년 수료                               | 1학년 수료     |
| 2771005 | 상상력인재학부 신입생                                 | 상상력인재학부 |
| 2771006 | 예술학부 동양화전공 신입생                            | 학과·전공 소속 |
| 2771007 | 사회과학부 신입생 (야간)                              | 새내기         |

## 검사

```bash
cd coursefit-fe && npm run check     # lint + typecheck + prettier
cd coursefit-be && uv run ruff check . && uv run mypy app && uv run pytest
```

GitHub에 올리면 `.github/workflows`의 두 워크플로가 같은 검사를 돌린다.

## 브랜치

| 브랜치 | 용도 |
|---|---|
| `develop` | 기본 브랜치. 작업은 여기로 모은다 |
| `main` | 운영(prod) 브랜치. `develop`에서 확인을 마친 것만 올린다 |

작업 브랜치는 `develop`에서 만들고 `<접두어>/<영역>-<내용>`으로 이름 짓는다 (예: `feat/fe-onboarding-edit`).

## 커밋 메시지 규칙

```
<접두어>(<영역>): <한 줄 요약>
```

**접두어**: 무엇을 한 커밋인지

| 접두어 | 쓰는 경우 |
|---|---|
| `feat` | 기능 추가 |
| `fix` | 버그 수정 |
| `refactor` | 동작은 그대로 두고 구조만 바꿈 |
| `style` | 화면 모양, 문구, 포맷만 바꿈 |
| `docs` | 문서 |
| `test` | 테스트 추가·수정 |
| `chore` | 설정, 의존성, 데이터 파일 갱신 |
| `ci` | CI 워크플로 |

**영역**: 어디를 바꿨는지

| 영역 | 대상 |
|---|---|
| `fe` | `coursefit-fe` |
| `be` | `coursefit-be` |
| `repo` | 루트의 공통 파일 (README, `.github`, `.gitignore`) |

- 한 커밋은 한 영역만 담는다. 프런트와 백엔드를 함께 바꿔야 하면 커밋을 나눈다.
- 요약은 한국어로 50자 안쪽, 마침표 없이 쓴다.
- 이유가 필요하면 한 줄 띄우고 본문에 적는다.

```
feat(fe): 온보딩 초안 조정 화면 추가
fix(be): 지난 학년 전공선택이 초안 맨 앞에 오던 문제 수정
ci(repo): 프런트엔드 검사에 빌드 단계 추가
```

## 프런트엔드 폴더 구조

```
coursefit-fe/src
├─ app/                     라우트만 둔다. 화면 내용은 features에서 가져온다
│  ├─ onboarding/           동의 + 로그인
│  ├─ onboarding/flow/      단계 화면 (?step= 으로 구분)
│  ├─ home/                 온보딩을 마친 뒤 도착하는 자리
│  └─ providers.tsx         TanStack Query, Motion 설정
├─ components/
│  ├─ ui/                   공용 컴포넌트 (Button, OptionCard, Notice, Chip, Meter, Tabs, Card, TextField ...)
│  └─ layout/               PhoneFrame(모바일 화면 틀), StepLayout(진행 막대 + 제목 + 하단 버튼)
├─ features/onboarding/     온보딩 화면
│  ├─ steps/                단계 화면 9개와 단계 id → 화면 표
│  ├─ components/           온보딩 안에서만 겹치는 조각 (GraduationCard 등)
│  ├─ api.ts                온보딩 API 함수
│  └─ OnboardingFlow.tsx    서버 상태에 맞는 단계 화면을 꺼내 그린다
├─ hooks/                   훅 (useFlowState, useStepData, useSubmitStep, useStudentId)
├─ lib/                     바깥 것을 감싼 코드: fetch(api.ts), localStorage(session.ts), 캐시 키(queryKeys.ts)
├─ utils/                   입력만으로 결과가 정해지는 작은 함수 (cn, format)
└─ types/                   백엔드 응답 타입
```

- 서버에서 온 데이터는 전부 TanStack Query로 다룬다. 화면에만 있는 상태는 `useState`로 충분해서 zustand는 넣지 않았다.
- 움직임은 Motion으로 넣되 0.15~0.25초의 짧은 전환만 쓴다 (단계 전환, 선택 표시, 막대 채워짐).

새 기능(홈, 로드맵 등)은 `features/<이름>`을 만들고, 두 기능 이상에서 쓰는 컴포넌트만 `components/ui`로 올린다.
색과 글꼴은 `app/globals.css`의 `@theme`에 토큰으로 정의되어 있다 (`bg-primary`, `text-muted` 등).

## 백엔드 구조

```
coursefit-be
├─ app/rules/        규칙 엔진 (순수 함수): graduation, flow, interest, draft
├─ app/api/          FastAPI 라우트와 화면용 데이터 조립
├─ app/catalog.py    기준 데이터 읽기
├─ app/store.py      학생 쪽 상태 (지금은 메모리, DB로 바꿀 자리)
├─ data/catalog/     기준 데이터: 편성표, 졸업 기준, 연계트랙, 문항
├─ data/mock/        목데이터 학생
└─ scripts/          기준 데이터와 목데이터를 다시 만드는 스크립트
```

## 아직 가정으로 둔 것

- 두 트랙의 전공기초가 같은 과목이면 양쪽 요건을 채운 것으로 본다 (`graduation_rules.json`의 `options`).
- 25학번 이후 교양 기준은 24학번 표를 그대로 쓴다.
- 과목은 편성표의 학기에 맞춰 초안에 넣는다. 실제 개설 학기와 다를 수 있다.
- 흥미 유형과 트랙의 연결표(`unit_interest.json`)는 임시값이다.
- 주야 구분은 학생 정보에만 있고, 트랙별 야간 개설 여부 자료가 없어 목록을 걸러 내지 않는다.
