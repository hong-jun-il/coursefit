<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# coursefit-fe 작업 안내

Next.js 16(App Router) + React 19 + Tailwind 4 프런트엔드. 저장소 공통 규칙은 [../AGENTS.md](../AGENTS.md)에 있다.

## 폴더 구조

```
coursefit-fe/src
├─ app/                     라우트만 둔다. 화면 내용은 features에서 가져온다
│  ├─ onboarding/layout.tsx 온보딩 공통 틀. 헤더(뒤로 가기)가 여기에 한 번만 있다
│  ├─ onboarding/           종정시 로그인 → 수집·이용 동의 → 불러오기
│  ├─ onboarding/flow/      단계 화면 (?step= 으로 구분)
│  ├─ layout.tsx            앱 전체의 틀. 화면 틀(PhoneFrame)과 하단 네브바가 여기에 한 번만 있다
│  ├─ (main)/               네브바의 탭이 여는 화면들 (묶음 이름일 뿐 주소에는 나오지 않는다)
│  ├─ (main)/home/          홈: 졸업요건 진행 현황과 로드맵 달성률
│  ├─ (main)/roadmap/       로드맵: 확정 로드맵 또는 탐색 로드맵, 학기 상세는 이 화면 위에 겹쳐 연다
│  ├─ (main)/my/            MY: 내 정보, 동의 내역으로 가는 줄, 로그아웃, 버전
│  ├─ (main)/timetable/     시간표: 내 시간표, 강의 찾기와 분반 고르기는 이 화면 위에 시트로 연다
│  ├─ (main)/community/     커뮤니티: 내 트랙의 글 목록
│  ├─ (sub)/                탭에서 한 단계 들어간 화면들. 위쪽에 뒤로 가기가 있고 네브바도 그대로 있다
│  ├─ (sub)/home/programs/  비교과 전체
│  ├─ (sub)/home/programs/[id]/  비교과 상세 (포스터 전체 보기는 이 화면 위에 겹쳐 연다)
│  ├─ (sub)/home/notices/   공지사항 전체
│  ├─ (sub)/my/consent/     수집·이용 동의 내역
│  ├─ (sub)/my/chats/       채팅 목록, [id]는 채팅방. 데스크톱에서 나란히 보이도록 목록은 layout.tsx에 있다
│  ├─ (sub)/timetable/recommend/  시간표 추천 (옵션 → 계산 중 → 결과)
│  ├─ (sub)/roadmap/track-change/  트랙 바꿔보기 (고르기 → 계산 중 → 결과)
│  ├─ (sub)/roadmap/publish/  내 로드맵 공개
│  ├─ (sub)/roadmap/seniors/  선배 로드맵 (이번 학기·랭킹·저장함), [id]는 상세, careers는 취업현황
│  ├─ (sub)/community/      글쓰기(new), 내 글(mine), 글 상세([id])와 수정([id]/edit)
│  ├─ admin/                관리자 화면. 로그인(login), 비밀번호 정하기(join). 뿌리의 data-admin을 보고 휴대폰 틀을 벗는다
│  ├─ admin/(panel)/        로그인한 관리자의 화면들. 왼쪽 메뉴가 layout에 있다: graduation, curriculum, demand, stats, reports, jobs, accounts
│  └─ providers.tsx         TanStack Query, Motion 설정
├─ components/
│  ├─ ui/                   공용 컴포넌트 (Button, OptionCard, icons, Notice, Chip, FilterChips, LoadError, Meter, Tabs, Card, TextField, PasswordField, Spinner, PhoneSkeleton, BottomSheet, ConfirmDialog, ReportSheet, PopMenu, EmptyState, CountBadge, Logo, motion)
│  └─ layout/               PhoneFrame, SideNav(데스크톱의 왼쪽 메뉴), OnboardingHeader, BottomNav, BottomBar, SubHeader, StepLayout, PagePlaceholder
├─ features/onboarding/     온보딩 화면 (steps/, components/, api.ts, LoginScreen, OnboardingFlow)
├─ features/home/           홈 화면과 그 아래 화면 (HomeScreen, ProgramsScreen, NoticesScreen, components/, api.ts). 데스크톱의 길과 졸업요건은 components/RoadHero·RequirementBoard
├─ features/roadmap/        로드맵 화면 (RoadmapScreen, TrackChangeScreen, components/, api.ts). 학기 시트의 내용은 components/TermDetail(상세)과 components/AddPanel·add/(담기), 로드맵 바꾸기·만들기 시트는 components/RoadmapSheets, 데스크톱의 학년별 칸은 components/YearBoard
├─ features/seniors/        선배 로드맵 화면 (SeniorsScreen, SeniorDetailScreen, CareersScreen, PublishScreen, components/, api.ts)
├─ features/timetable/      시간표 화면 (TimetableScreen, components/WeekGrid·FindPanel(강의 찾기의 내용)·FindSheet(휴대폰에서 그것을 담는 시트)·PickSheet·SectionRows·UntimedRow(시간 없는 강의 줄)·EmptyTimetable·TermPicker·TimetableActions, useFinding(강의 찾기를 여닫는 상태), api.ts). 시간표 추천은 recommend/ (RecommendScreen: 옵션 → 계산 중 → 결과)
├─ features/community/      커뮤니티 화면 (CommunityScreen, PostScreen, WriteScreen, EditScreen, MineScreen, components/, api.ts, shrink.ts: 사진 줄이기)
├─ features/chat/           1:1 채팅 (ChatsScreen: 목록과 틀, ChatRoomScreen, components/, api.ts). ChatLink가 앱 전체에서 웹소켓 하나를 쥐고(socket.ts) 온 소식을 캐시에 넣는다(cache.ts)
├─ features/my/             MY 화면 (MyScreen, ConsentScreen, components/, api.ts). 탈퇴는 화면이 아니라 components/LeaveDialog 창이다
├─ features/admin/          관리자 화면. 메뉴마다 폴더 하나(graduation, curriculum, demand, stats, reports, jobs, accounts)이고, 함께 쓰는 것은 components/ (AdminFrame: 메뉴와 로그인 확인, parts: 제목·탭·검색, Picker: 고르는 칸, Modal: 창·옆 창, HistoryDrawer: 변경 이력, useDragLists: 끌어 옮기기, useAddress: 고른 것을 주소에 두기, useUnsaved: 저장하지 않고 떠날 때 묻기). api.ts
├─ stories/                스토리북 공통: 화면 틀(page.tsx), 가짜 API(mockApi.ts), 화면 데이터 예시(fixtures/api.json)
├─ hooks/                   훅 (useFlowState, useStepData, useSubmitStep, useOnboardingHeader, useStudentId, useRequireStudent, useSignOut, useLoginExpired, usePrograms, useNotices, useMe, useChatMe, useSheet, useDebounced, useLeaveGuard, useVisit, useIsDesktop, useSideFolded, useSlide)
├─ stores/                  zustand 스토어 (온보딩 헤더의 뒤로 가기와 테스트 문항 표시, 토스트, 보고 있는 로드맵, 선배 로드맵의 탭, 채팅의 보내는 중인 메시지와 쓰다 만 글)
├─ lib/                     바깥 것을 감싼 코드: fetch(api.ts), localStorage(session.ts), 캐시 키(queryKeys.ts)
├─ utils/                   입력만으로 결과가 정해지는 작은 함수 (cn, format, korean, hangulKeys, date)
└─ types/                   백엔드 응답 타입
```

## 프로젝트 규칙

- 새 기능은 `features/<이름>`을 만든다. 두 기능 이상에서 쓰는 컴포넌트만 `components/ui`로 올린다.
- `app/`의 `page.tsx`는 화면 컴포넌트를 불러 그리기만 한다. 로직을 두지 않는다.
- 서버에서 온 데이터는 전부 TanStack Query로 다룬다. 캐시 키는 `lib/queryKeys.ts`에 모은다.
- 웹소켓으로 온 소식도 TanStack Query의 캐시에 넣는다 (`features/chat/cache.ts`). 마침 다시 받는 중이면 옛 응답이 덮어쓰므로, 고친 뒤 다시 받는다.
- 누르자마자 바뀌어야 하는 동작(담기 등)은 화면을 먼저 바꾸고 실패하면 되돌린다 (`hooks/usePrograms.ts`의 `useSaveProgram` 참고).
- 캐시 키에는 학번이 없다. 로그아웃할 때 캐시를 통째로 비운다 (`hooks/useSignOut.ts`). 비우지 않으면 다음에 로그인한 학생에게 앞사람의 화면이 잠깐 보인다.
- 로그인이 풀린 것(401)은 화면에서 다루지 않는다. `hooks/useLoginExpired.ts`가 앱 전체에서 다룬다. 보여줄 데이터가 없는 화면이면 로그인 화면으로 보내고, 이미 보고 있거나 저장하던 화면이면 쓰던 글이 남게 두고 "로그인" 버튼이 있는 토스트를 띄운다.
- zustand는 화면끼리 주고받는 상태에만 쓴다. 온보딩 헤더, 토스트, 보고 있는 로드맵, 선배 로드맵의 탭, 채팅의 보내는 중인 메시지와 쓰다 만 글이다. 학생마다 다른 것은 로그아웃할 때 함께 비운다.
- 시트에서 다음 단계로 넘어갈 때 시트를 하나 더 띄우지 않는다. `BottomSheet`의 `view`만 바꿔 같은 시트 안에서 내용을 바꾸고, 왼쪽 위에 뒤로 가기를 둔다.
- 잠깐 알리고 사라질 안내는 토스트로 띄운다 (`stores/toastStore.ts`의 `toast`). 토스트는 `components/ui/Toaster.tsx`가 앱 전체에 한 번만 그린다.
- 시안에는 있지만 아직 만들지 않은 기능의 버튼은 넣지 않는다 (2026-12-16 결정). 무엇을 뺐는지는 문서에 적는다.
- 화면의 데이터를 받지 못했을 때는 `components/ui/LoadError`를 쓴다. 다시 시도 버튼이 함께 나온다. 화면에 보일 문구가 있는 오류는 `ApiError`로 던진다.
- 새 화면의 `page.tsx`에는 `metadata.title`을 적는다. 입력칸의 글자는 16px 이상으로 둔다 (더 작으면 아이폰이 화면을 확대한다).
- 화면 위에 뜨는 시트와 창은 `hooks/useSheet`를 쓴다. 뒤 화면을 막고, 닫히면 누른 버튼으로 초점을 되돌린다.
- 여러 화면에 걸쳐 그대로 있어야 하는 것은 `layout.tsx`에 둔다. 하단 네브바는 최상위 `app/layout.tsx`에 있어 모든 화면에 항상 나온다. 로그인 전인 온보딩에서만 숨는다 (`BottomNav`가 주소를 보고 숨긴다). 온보딩 헤더는 `onboarding/layout.tsx`에 있다.
- 네브바가 항상 있으므로, 화면 맨 아래에 붙는 버튼은 네브바 위에 온다. 화면의 큰 버튼은 `components/layout/BottomBar`에 넣어 스크롤해도 같은 자리에 고정한다. 맨 아래 여백을 크게 잡지 않는다.
- **줄 간격은 1.2배로 고정한다.** `normal`로 두면 글꼴이 늦게 바뀔 때 화면이 밀린다. `globals.css`에서 Tailwind의 기본 줄 간격(1.5배)을 껐다. 시안에 `line-height`가 적힌 글에만 `leading-[1.4]`처럼 직접 준다. 이것이 어긋나면 화면 전체가 세로로 늘어난다.
- **시안과 맞는지는 크기로 확인한다.** 시안 화면과 우리 화면을 같은 너비(390px)로 띄워 카드의 높이를 재면 차이가 바로 드러난다. 구분선이 있는 줄은 줄 높이에 선이 포함되어야 한다.
- 색과 글꼴은 `app/globals.css`의 `@theme` 토큰을 쓴다 (`bg-primary`, `text-muted`). 색 값을 직접 쓰지 않고, 시안에 새 색이 있으면 토큰을 더한다.
- 큰 버튼은 높이 56px·모서리 16px(`h-14 rounded-2xl`), 시트·모달의 덮개는 `bg-ink/45`, 위험·경고는 `danger` 색 하나, 날짜는 `2026.12.02`, 드롭다운 화살표는 `components/ui/Chevron`, 빈 화면의 제목은 19px·800으로 통일한다 (시안 2026-12-11).
- 움직임은 Motion으로 넣는다. 누름·선택 같은 상태 전환은 0.15~0.25초로 짧게 하고, 입력칸과 버튼의 포커스·선택 전환은 200ms로 맞춘다.
- 바탕이나 테두리가 있는 버튼에는 `press`를 붙인다 (`globals.css`). 누르면 150ms 동안 0.96배로 작아지고, 색은 200ms로 바뀐다. 목록의 줄이나 글자만 있는 링크는 `active:opacity-60`을 쓴다.
- 화면 가운데에 뜨는 창(모달)은 아래에서 올라오지 않고 제자리에서 나타난다 (살짝 커지며 또렷해진다). 아래에서 올라오는 것은 휴대폰의 시트뿐이다. `BottomSheet`도 데스크톱에서는 가운데의 창이라 제자리에서 나타난다 (2026-12-19). 내 로드맵의 담기도 데스크톱에서 가운데 창이다. 820px로 넓게 띄워 왼쪽에 이 학기에 든 것, 오른쪽에 탭과 목록을 둔다 (`BottomSheet`의 `large`). 시안 8c의 오른쪽 칸 안은 써 보고 되돌렸다 (2026-12-19).
- 시트와 창은 닫힐 때 150ms로 열릴 때보다 짧게 한다. 안에서 스크롤되는 곳에는 `overscroll-contain`을 붙인다.
- 닫기·뒤로·더보기는 글자(✕ ‹ ⋯)로 쓰지 않고 `components/ui/icons`의 아이콘을 쓴다.
- 화면이 처음 나타날 때의 효과(카드 등장, 숫자 세기, 막대 차오르기)는 0.35~0.6초까지 쓴다. 통통 튀는 효과는 쓰지 않는다.
- 등장 효과는 데이터를 기다렸다가 그릴 때만 튼다. 받아 둔 데이터로 바로 그리거나 다른 탭에 다녀왔을 때는 틀지 않는다 (`components/ui/motion.tsx`의 `Intro`, `Rise`, `CountUp`, `Track`, `Fill`을 쓴다).
- 고른 것을 나타내는 바탕이나 밑줄(탭, 왼쪽 메뉴)은 `hooks/useSlide`로 옆 칸까지 미끄러지게 한다. 바탕은 `-z-1`로 글자 뒤에 두고, 묶음의 바깥에 `isolate`를 준다. **Motion의 `layoutId`는 쓰지 않는다.** 앞 자리를 페이지 맨 위에서부터 재서 기억하기 때문에, 스크롤한 채 화면을 옮기거나 떠났던 화면이 다시 나타나면 스크롤한 만큼 떨어진 곳에서 날아온다. 이름을 화면마다 따로 줘도 마찬가지이고, `layoutRoot`는 `fixed`인 틀에서만 듣고 `sticky`에서는 소용이 없다 (2026-12-21).
- 떠난 화면은 숨긴 채 남아 있다가 다시 나타난다. 그때 Motion은 조각마다 `initial`부터 다시 재생하므로, 앱 전체를 `KeepShown`으로 감싸 막아 두었다 (`components/ui/motion.tsx`). 작은 메뉴와 창은 닫힐 때도 `AnimatePresence`로 사라지게 하되, 연 채로 다른 화면에 다녀올 수 있는 것(펼친 목록, 옆 칸, 카드)에는 Motion의 것 대신 `components/ui/motion`의 `AnimatePresence`를 쓴다.
- 마우스를 올렸을 때 목록의 줄은 옅은 바탕(`lg:hover:bg-surface/70`)으로 알린다. 줄이나 버튼을 흐리게 하거나(`opacity`) 어둡게 하지(`filter`) 않는다. 꺼진 것처럼 보이고 연한 색 버튼이 탁해진다 (2026-12-18).
- 막대처럼 값에 따라 크기가 바뀌는 것은 CSS 전환으로 움직인다.
- 백엔드는 숫자를 주고 프런트가 문구를 만든다. 문구는 시안과 같게 쓴다.
- 바깥 이미지는 `next/image`로 보여준다. 파일을 우리 쪽에 저장하지 않고 Next.js가 크기만 줄인다. 허용할 주소는 `next.config.ts`의 `images.remotePatterns`에 더한다.
- 주소의 값(`[id]`)을 읽는 화면은 `page.tsx`에서 `Suspense`로 감싼다. 감싸지 않으면 빌드가 실패한다.
- **데스크톱은 화면 너비로 나눈다 (1024px, `lg`).** 기본은 가운데의 좁은 흰 기둥에 휴대폰 화면이 그대로 나온다. 넓게 쓸 화면은 뿌리에 `data-wide`를 달고 `lg:` 클래스로 배치를 바꾼다. 불러오는 동안에도 넓게 둬야 좁은 기둥이 잠깐 나왔다 사라지지 않는다. `Spinner`에는 이미 달려 있고, 휴대폰 모양의 뼈대는 `PhoneSkeleton`으로 감싼다. 그리는 구조가 달라질 때만 `useIsDesktop`을 쓴다. 화면 위에 뜨는 시트와 창에는 `pl-[var(--side,0px)]`를 줘서 왼쪽 메뉴를 뺀 본문 가운데에 맞춘다.
- `globals.css`의 `@theme`에 색 토큰을 더한 뒤에는 개발 서버를 다시 띄운다. 다시 띄우기 전에는 새 클래스가 화면에 나오지 않는다.
- 시트나 창을 띄우기 전에 그 안에 보일 데이터를 먼저 받아 둔다 (`ensureQueryData`). 뜬 뒤에 받으면 올라오는 도중에 높이가 바뀐다.
- 왼쪽 메뉴를 접어도 로고와 아이콘은 제자리에 있어야 한다. 접은 뒤에는 로고 자리가 펼치기 단추가 된다 (`SideNav`).
- 눌러서 여닫는 단추는 열렸을 때도 너비가 같아야 한다. 배지를 감추면 옆의 단추들이 밀린다.
- 색 토큰은 클래스 이름을 그대로 적어야 만들어진다 (`bg-tt1`). `var(--color-tt${n})`처럼 이어 붙이면 Tailwind가 변수를 내보내지 않는다.
- **관리자 화면은 학생 화면과 부품을 섞지 않는다.** 창은 `features/admin/components/Modal`, 고르는 칸은 `Picker`를 쓴다. 학생 화면의 `BottomSheet`와 네브바는 쓰지 않는다. 요청은 `adminApi`로 보내고, 누구인지는 쿠키가 알린다. 고른 탭·학부·학기는 state가 아니라 주소에 둔다 (`useAddress`).
- **관리자가 고치는 화면은 고친 것을 말없이 잃지 않게 한다.** 고친 것이 있으면 `useUnsaved`로 알리고, 링크가 아닌 것(탭, 고르는 칸, 로그아웃)은 `useLeave`를 거쳐 떠난다. 고치는 동안에는 서버에서 새 값을 받아도 바꾸지 않고, 저장할 때 고치기 시작한 때의 `version`을 함께 보낸다.
- 관리자 화면의 새 `page.tsx`에는 `export const instant = false`를 적는다. 누구인지 확인한 뒤에야 그리는 화면이라, 개발 서버의 "바로 보이는지" 검사에 걸린다.
- 고친 뒤에는 `npm run check`(lint + typecheck + prettier)를 돌린다. `layout.tsx`를 더하거나 옮겼으면 `npx next typegen`을 먼저 돌린다.

## 스토리북

`npm run storybook`으로 띄운다 (http://localhost:6006).

- **페이지 스토리**는 화면 컴포넌트 옆에 `<화면>.stories.tsx`로 두고, 제목은 `페이지/<탭>/<화면>`이다 (예: `페이지/로드맵/로드맵`). 앱의 페이지(`app/**/page.tsx`)마다 하나씩 있다.
- 페이지 스토리는 `stories/page.tsx`의 `pageMeta`와 `route("/주소", { student, query, params, api })`를 쓴다. 앱과 같은 화면 틀·네브바로 감싸고, `/api` 요청은 `stories/mockApi.ts`가 `fixtures/api.json`의 응답으로 대신 답한다.
- `fixtures/api.json`은 가상 학생으로 백엔드 응답을 받아 적은 것이다. 응답 모양이 바뀌면 `cd ../coursefit-be && uv run pytest tests/dump_story_fixtures.py`로 다시 만든다. 손으로 고치지 않는다.
- 화면 조각의 스토리는 `컴포넌트/<기능>/<이름>`으로 둔다.

## React 모범 사례

### 컴포넌트와 렌더

- **렌더는 순수하게 둔다.** 같은 props와 state면 같은 결과가 나와야 한다. 렌더 중에 props나 state를 고치지 않고, 요청·타이머·저장소 쓰기 같은 부수 효과를 일으키지 않는다.
- **컴포넌트 안에서 컴포넌트를 정의하지 않는다.** 렌더마다 새 컴포넌트가 되어 state가 사라진다. 파일 최상위에 둔다.
- **한 컴포넌트는 한 가지 일을 한다.** 길어지면 화면 조각으로 나누되, 한 곳에서만 쓰는 조각은 같은 파일이나 그 기능의 `components/`에 둔다.
- **목록의 `key`는 데이터의 고유한 값으로 준다.** 순서가 바뀌거나 항목이 빠질 수 있는 목록에 배열 인덱스를 쓰지 않는다.
- **조건부 렌더에서 숫자를 그대로 `&&`에 쓰지 않는다.** `count && <X />`는 0을 화면에 그린다. `count > 0 && <X />`로 쓴다.

### 상태

- **계산할 수 있는 값은 state로 두지 않는다.** props나 다른 state에서 나오는 값은 렌더 중에 계산한다. state로 복사해 두면 어긋난다.
- **state는 쓰는 곳 가장 가까이에 둔다.** 두 컴포넌트가 같이 써야 할 때만 공통 부모로 올린다.
- **state는 바꾸지 않고 새로 만든다.** 배열과 객체를 직접 고치지 않고 새 값을 넣는다 (`[...list, item]`, `{ ...obj, key }`).
- **이전 값에 기대는 갱신은 함수로 넘긴다.** `setCount((c) => c + 1)`.
- **props가 바뀔 때 state를 비워야 하면 `key`를 바꾼다.** Effect로 state를 되돌리지 않는다.
- **서버 데이터를 `useState`에 옮겨 담지 않는다.** TanStack Query가 가진 값을 그대로 쓰고, 고칠 때는 mutation과 캐시 갱신(`setQueryData`, `invalidateQueries`)으로 한다.

### Effect

- **Effect는 바깥 시스템과 맞출 때만 쓴다.** 브라우저 API, 구독, 타이머, 라우터 이동 같은 것이다.
- **이런 일에는 Effect를 쓰지 않는다.** 값 계산(렌더 중에 한다), 사용자 동작에 대한 반응(이벤트 핸들러에서 한다), 데이터 가져오기(TanStack Query로 한다), props에 맞춘 state 초기화(`key`로 한다).
- **의존성 배열을 속이지 않는다.** Effect 안에서 쓰는 값은 모두 넣고, lint 경고를 끄지 않는다. 의존성이 너무 자주 바뀌면 Effect를 쪼개거나 값을 Effect 안으로 옮긴다.
- **정리 함수를 돌려준다.** 구독, 타이머, 이벤트 리스너는 Effect가 다시 돌거나 컴포넌트가 사라질 때 걷어 낸다.
- **이 버전의 Next.js는 떠난 라우트를 숨긴 채로 남겨 둔다.** 화면을 떠나도 컴포넌트 state가 남으므로, 돌아왔을 때 처음 상태여야 하는 화면은 이동 뒤에 state를 되돌린다 (`LoginScreen` 참고).

### 훅

- **훅은 최상위에서만 부른다.** 조건문, 반복문, 이른 `return` 뒤에서 부르지 않는다.
- **반복되는 상태 로직은 `hooks/`의 커스텀 훅으로 뺀다.** 이름은 `use`로 시작하고, 한 가지 일을 한다.
- **`useMemo`와 `useCallback`은 필요가 보일 때만 쓴다.** 계산이 실제로 무겁거나, 참조가 바뀌면 Effect나 메모된 자식이 다시 도는 경우다. 습관적으로 감싸지 않는다.
- **ref는 렌더에 쓰이지 않는 값에만 쓴다.** 렌더 중에 `ref.current`를 읽거나 쓰지 않는다.

### 서버 컴포넌트와 클라이언트 컴포넌트

- **기본은 서버 컴포넌트다.** state, Effect, 이벤트 핸들러, 브라우저 API가 필요한 파일에만 `"use client"`를 붙인다.
- **`"use client"`는 필요한 가장 안쪽에 붙인다.** 레이아웃과 페이지는 서버 컴포넌트로 두고, 상호작용이 있는 조각만 클라이언트로 만든다.
- **브라우저에만 있는 값은 서버에서 읽지 않는다.** `localStorage` 같은 값은 `useSyncExternalStore`로 읽어 서버와 브라우저의 첫 화면이 어긋나지 않게 한다 (`useStudentId` 참고).

### 접근성

- **누를 수 있는 것은 `<button>`이나 `<a>`(`Link`)로 만든다.** `div`에 `onClick`을 달지 않는다. 페이지 이동은 `Link`, 동작은 `button`이다.
- **입력칸에는 `label`을 잇는다.** 아이콘만 있는 버튼에는 `aria-label`을 준다.
- **글자 없이 뜻을 전하는 그림에는 설명을 붙인다.** 막대와 차트는 `role="img"`와 `aria-label`로 값을 읽어 준다. 꾸밈용 아이콘은 `aria-hidden`으로 숨긴다.
- **색만으로 상태를 전하지 않는다.** "충족 ✓", "남음"처럼 글자를 함께 쓴다.

### 타입

- **`any`를 쓰지 않는다.** 백엔드 응답 타입은 `types/`에 두고 API 함수에서 지정한다.
- **상태가 여러 모양이면 구분된 유니언으로 쓴다.** `kind: "main" | "explore"`처럼 나누고, 화면에서 `kind`로 갈라 그린다.
- **props 타입은 컴포넌트 옆에 둔다.** 여러 곳에서 쓰는 타입만 `types/`로 올린다.
