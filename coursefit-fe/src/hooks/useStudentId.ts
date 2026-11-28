"use client";

import { useSyncExternalStore } from "react";
import { getStudentId } from "@/lib/session";

const noop = () => () => {};

/**
 * 학번을 읽는다. 서버에서 그릴 때는 알 수 없으므로 undefined,
 * 브라우저에서는 학번 또는 null(로그인 안 함)이다.
 */
export function useStudentId(): string | null | undefined {
  return useSyncExternalStore(noop, getStudentId, () => undefined);
}
