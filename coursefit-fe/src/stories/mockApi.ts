import adminFixtures from "./fixtures/admin.json";
import fixtures from "./fixtures/api.json";

/**
 * 스토리에서 쓰는 가짜 API. 화면이 fetch로 부르는 /api 요청을 가로채, 백엔드 테스트로 뽑아 둔 응답
 * (fixtures/api.json, coursefit-be/tests/dump_story_fixtures.py가 만든다)을 돌려준다. 모두 가상 데이터다.
 */
export type Persona = keyof typeof fixtures;
/** 관리자 화면을 여는 사람: 전체 관리자, 단과대 관리자, 커뮤니티 운영 (coursefit-be/tests/dump_admin_fixtures.py가 만든다) */
export type AdminPersona = keyof typeof adminFixtures;
type Book = Record<string, unknown>;

const SESSION = "coursefit.studentId";

/** 책에서 요청에 맞는 응답을 찾는다. 쿼리가 조금 달라도(다른 학기의 담기 목록 등) 주소가 같으면 가장 비슷한 것을 쓴다. */
function find(book: Book, method: string, url: URL): unknown {
  const path = url.pathname.replace(/^\/api/, "");
  const exact = `${method} ${path}${url.search}`;
  if (exact in book) return book[exact];
  let best: unknown;
  let score = -1;
  for (const key of Object.keys(book)) {
    if (!key.startsWith(`${method} /`)) continue;
    const candidate = new URL(key.slice(method.length + 1), "http://story");
    if (candidate.pathname !== path) continue;
    let same = 0;
    candidate.searchParams.forEach((value, name) => {
      if (url.searchParams.get(name) === value) same += 1;
    });
    if (same > score) [best, score] = [book[key], same];
  }
  return best;
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

/**
 * fetch를 바꿔 끼우고, 되돌리는 함수를 돌려준다.
 * persona가 null이면 로그인하지 않은 상태다. overrides는 "GET /home"처럼 적어 그 응답만 바꾼다.
 */
export function installMockApi(persona: Persona | null, overrides: Book = {}): () => void {
  const real = window.fetch;
  // 그 학생의 응답에 없는 것(커뮤니티 닉네임, 비교과 목록 등 함께 쓰는 데이터)은 3학년 학생의 것을 쓴다
  const book: Book = { ...fixtures.confirmed, ...(persona ? fixtures[persona] : {}), ...overrides };
  if (persona) window.localStorage.setItem(SESSION, "story");
  else window.localStorage.removeItem(SESSION);
  window.fetch = async (input, init) => {
    const url = new URL(
      typeof input === "string" || input instanceof URL ? input : input.url,
      window.location.origin,
    );
    if (!url.pathname.startsWith("/api/")) return real(input, init);
    const method = (init?.method ?? "GET").toUpperCase();
    const body = find(book, method, url);
    if (body !== undefined) return json(body);
    // 담기·저장 같은 동작은 성공한 것으로 친다. 화면의 데이터는 바뀌지 않는다
    if (method !== "GET") return json({ ok: true, id: 1 });
    console.warn(`[스토리] 예시 데이터가 없는 요청: ${method} ${url.pathname}${url.search}`);
    return json({ detail: "스토리에 없는 데이터예요." }, 404);
  };
  return () => {
    window.fetch = real;
  };
}

/** 관리자 한 명이 받는 응답 묶음. 그 역할의 응답에 없는 것은 전체 관리자의 것을 쓴다. */
export function adminBook(persona: AdminPersona): Book {
  return { ...adminFixtures.all, ...adminFixtures[persona] };
}

/** 한 학생의 응답 묶음에서 하나를 꺼낸다 (스토리에서 응답을 바꿔 끼울 때 쓴다). */
export function fixture(persona: Persona, key: string): unknown {
  const book: Book = fixtures[persona];
  if (!(key in book)) throw new Error(`fixtures/api.json에 "${key}"가 없어요 (${persona})`);
  return book[key];
}
