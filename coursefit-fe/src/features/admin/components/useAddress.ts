"use client";

import { useSearchParams } from "next/navigation";
import { useCallback } from "react";
import { search, type Params } from "../api";

/**
 * 주소의 ? 값을 읽고 바꾼다. 고른 탭, 학부, 학기를 주소에 두어 새로 고치거나 링크로 열어도 그대로 보인다.
 * 화면을 옮기는 것이 아니라서 방문 기록을 쌓지 않는다.
 */
export function useAddress(): [URLSearchParams, (changes: Params) => void] {
  const params = useSearchParams();
  const change = useCallback((changes: Params) => {
    const now = Object.fromEntries(new URLSearchParams(window.location.search));
    const next = search({ ...now, ...changes });
    window.history.replaceState(null, "", window.location.pathname + next);
  }, []);
  return [params, change];
}
