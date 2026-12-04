"use client";

import { useEffect, useRef } from "react";

/**
 * 아래에서 올라오는 시트의 공통 동작: 열리면 시트로 초점을 옮기고, Esc로 닫고, 뒤 화면이 스크롤되지 않게 한다.
 * 돌려준 ref를 시트의 바깥 요소에 단다.
 */
export function useSheet(onClose: () => void) {
  const sheet = useRef<HTMLDivElement>(null);
  useEffect(() => {
    sheet.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);
  return sheet;
}
