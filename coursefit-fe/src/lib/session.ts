/**
 * 로그인할 때 서버가 준 세션 값을 브라우저에 보관하고, 요청마다 X-Student-Id 헤더로 보낸다.
 * 값은 추측할 수 없는 토큰이다. 학번이 아니다. 값의 뜻을 화면에서 쓰지 않는다.
 */
const KEY = "coursefit.studentId";

export function getStudentId(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(KEY);
}

export function setStudentId(id: string): void {
  window.localStorage.setItem(KEY, id);
}

export function clearStudentId(): void {
  window.localStorage.removeItem(KEY);
}
