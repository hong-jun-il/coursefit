/** 목데이터 단계의 세션: 학번만 브라우저에 보관한다. 실제 인증을 붙일 때 이 파일을 바꾼다. */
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
