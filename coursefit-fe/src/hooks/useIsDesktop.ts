"use client";

import { useSyncExternalStore } from "react";

const QUERY = "(min-width: 1024px)";

function subscribe(onChange: () => void): () => void {
  const media = window.matchMedia(QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

/**
 * 데스크톱 너비(1024px~)인지. 기기를 알아내지 않고 화면 너비만 본다 (Tailwind의 lg와 같은 기준).
 * 모양만 다를 때는 lg: 클래스를 쓰고, 그리는 구조가 달라질 때만 이 훅을 쓴다. 서버에서는 늘 false다.
 */
export function useIsDesktop(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(QUERY).matches,
    () => false,
  );
}
