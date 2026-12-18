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

/** 시트 때문에 막아 둔 요소와, 막은 시트의 수. 시트가 겹쳐도 모두 닫힐 때까지 풀지 않는다 */
const blocked = new Map<Element, number>();

/** 시트 뒤의 화면을 누르거나 Tab으로 갈 수 없게 막는다. 어두운 덮개(닫기 버튼)와 토스트는 그대로 둔다. */
function blockBehind(sheet: HTMLElement): () => void {
  // 시트와 덮개를 함께 감싼, 화면에 고정된 요소
  let layer: HTMLElement = sheet;
  while (layer.parentElement && getComputedStyle(layer).position !== "fixed") {
    layer = layer.parentElement;
  }
  const mine: Element[] = [];
  for (let node: Element = layer; node.parentElement && node !== document.body;) {
    for (const other of node.parentElement.children) {
      if (other === node || other.hasAttribute("data-toaster")) continue;
      // 화면이 스스로 막아 둔 것(접힌 학기 등)은 건드리지 않는다
      if (other.hasAttribute("inert") && !blocked.has(other)) continue;
      blocked.set(other, (blocked.get(other) ?? 0) + 1);
      other.setAttribute("inert", "");
      mine.push(other);
    }
    node = node.parentElement;
  }
  return () => {
    for (const other of mine) {
      const left = (blocked.get(other) ?? 1) - 1;
      if (left > 0) blocked.set(other, left);
      else {
        blocked.delete(other);
        other.removeAttribute("inert");
      }
    }
  };
}

/**
 * 화면 위에 뜨는 시트와 창의 공통 동작: 열리면 안으로 초점을 옮기고, Esc로 닫고, 뒤 화면은 스크롤되거나 눌리지 않게 한다.
 * 닫히면 열 때 누른 버튼으로 초점을 되돌린다. 돌려준 ref를 시트의 바깥 요소에 단다.
 */
export function useSheet(onClose: () => void) {
  const sheet = useRef<HTMLDivElement>(null);
  // 화면이 다시 그려져 onClose가 새로 만들어져도 초점을 다시 옮기지 않는다 (글을 적는 중일 수 있다)
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  }, [onClose]);
  useEffect(() => {
    const opener = document.activeElement;
    const panel = sheet.current;
    const unblock = panel ? blockBehind(panel) : undefined;
    panel?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close.current();
    };
    const unlock = lockScroll();
    window.addEventListener("keydown", onKey);
    return () => {
      unlock();
      unblock?.();
      window.removeEventListener("keydown", onKey);
      // 다른 시트로 초점이 이미 옮겨 갔으면 그대로 둔다
      const now = document.activeElement;
      const lost = !now || now === document.body || panel?.contains(now);
      if (lost && opener instanceof HTMLElement && opener.isConnected) {
        opener.focus({ preventScroll: true });
      }
    };
  }, []);
  return sheet;
}
