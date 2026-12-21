"use client";

import { useState, type RefCallback } from "react";

/** 표시가 떠난 칸. 미끄러지던 도중이었으면 칸의 제자리에서 벗어나 있던 만큼(px)과 그때의 너비도 함께 둔다 */
type Spot = { cell: HTMLElement; x: number; y: number; width: number | null };

/**
 * 고른 것을 나타내는 바탕이나 밑줄을 앞 칸에서 새 칸까지 미끄러지게 한다 (왼쪽 메뉴, 탭).
 * 돌려준 ref를 고른 칸의 바로 아래에 그리는 표시에 단다. 표시의 자리와 크기는 클래스로 정하고, 너비는 칸과 같게 둔다.
 *
 * Motion의 layoutId를 쓰지 않는 이유: layoutId는 앞 자리를 페이지 맨 위에서부터 재서 기억한다.
 * 화면을 옮기면 스크롤이 맨 위로 돌아가므로, 화면에 붙어 있는(sticky) 메뉴에서는 스크롤한 만큼 떨어진 곳에서 날아온다.
 * 여기서는 두 칸의 자리를 옮기는 순간에 함께 재므로 스크롤과 상관이 없다.
 */
export function useSlide(): RefCallback<HTMLElement> {
  const [attach] = useState(createSlider);
  return attach;
}

function createSlider(): RefCallback<HTMLElement> {
  let last: Spot | null = null;
  return (mark) => {
    const cell = mark?.parentElement;
    if (!mark || !cell) return;
    const sliding = last && slide(mark, cell, last);
    return () => {
      last = { cell, x: 0, y: 0, width: null };
      if (sliding?.playState === "running") {
        // 미끄러지는 도중에 다른 것을 고르면 지금 보이는 자리에서 이어 간다
        const now = mark.getBoundingClientRect();
        sliding.cancel();
        const rest = mark.getBoundingClientRect();
        last = { cell, x: middle(now) - middle(rest), y: now.top - rest.top, width: now.width };
      }
      // 다른 것을 골랐으면 새 표시가 곧바로(같은 커밋에서) 붙는다. 그러지 않으면 화면을 떠난 것이니 자리를 잊는다.
      // 잊지 않으면 숨어 있는 동안 고른 것이 바뀌었을 때, 돌아온 화면에서 표시가 혼자 미끄러진다
      queueMicrotask(() => {
        last = null;
      });
    };
  };
}

const middle = (box: DOMRect) => box.left + box.width / 2;

function slide(mark: HTMLElement, cell: HTMLElement, last: Spot): Animation | null {
  const from = last.cell.getBoundingClientRect();
  const to = cell.getBoundingClientRect();
  if (from.width === 0 || to.width === 0) return null;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return null;
  const x = middle(from) + last.x - middle(to);
  const y = from.top + last.y - to.top;
  const scale = (last.width ?? from.width) / to.width;
  // transform만 움직이면 새 화면을 그리느라 바쁜 동안에도 끊기지 않는다
  return mark.animate(
    [
      { transform: `translate(${x}px, ${y}px) scaleX(${scale})` },
      { transform: "translate(0px, 0px) scaleX(1)" },
    ],
    { duration: 220, easing: "ease-out" },
  );
}
