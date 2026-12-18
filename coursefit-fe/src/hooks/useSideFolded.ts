"use client";

import { useSyncExternalStore } from "react";

const KEY = "coursefit.sideFolded";
const EVENT = "coursefit:side-folded";

function subscribe(onChange: () => void): () => void {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** 데스크톱의 왼쪽 메뉴를 접어 두었는지. 브라우저에 적어 두어 다시 들어와도 그대로다. 서버에서는 늘 펼친 것으로 본다. */
export function useSideFolded(): [boolean, (folded: boolean) => void] {
  const folded = useSyncExternalStore(
    subscribe,
    () => window.localStorage.getItem(KEY) === "1",
    () => false,
  );
  const set = (next: boolean) => {
    if (next) window.localStorage.setItem(KEY, "1");
    else window.localStorage.removeItem(KEY);
    window.dispatchEvent(new Event(EVENT));
  };
  return [folded, set];
}
