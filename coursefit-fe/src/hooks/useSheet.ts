"use client";

import { useEffect, useRef } from "react";

// 시트를 바꿔 열면 닫히는 시트와 열리는 시트가 잠깐 함께 있다. 마지막 시트가 사라질 때만 스크롤을 풀어 준다
let locks = 0;

function lockScroll(): () => void {
  locks += 1;
  document.body.style.overflow = "hidden";
  return () => {
    locks -= 1;
    if (locks === 0) document.body.style.overflow = "";
  };
}

/**
 * 아래에서 올라오는 시트의 공통 동작: 열리면 시트로 초점을 옮기고, Esc로 닫고, 뒤 화면이 스크롤되지 않게 한다.
 * 돌려준 ref를 시트의 바깥 요소에 단다.
 */
export function useSheet(onClose: () => void) {
  const sheet = useRef<HTMLDivElement>(null);
  // 화면이 다시 그려져 onClose가 새로 만들어져도 초점을 다시 옮기지 않는다 (글을 적는 중일 수 있다)
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  }, [onClose]);
  useEffect(() => {
    sheet.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close.current();
    };
    const unlock = lockScroll();
    window.addEventListener("keydown", onKey);
    return () => {
      unlock();
      window.removeEventListener("keydown", onKey);
    };
  }, []);
  return sheet;
}
