"use client";

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";

/** 놓을 자리: 어느 목록의 몇 번째인지. 번호는 끌고 있는 것을 뺀 목록에서 센다 */
export type Spot = { list: string; index: number };
export type Drag = {
  id: string;
  /** 떠 있는 조각을 그릴 자리 (화면 기준) */
  left: number;
  top: number;
  width: number;
  to: Spot | null;
};

/** 이만큼 움직여야 끄는 것으로 본다. 그보다 적으면 그냥 누른 것이다 */
const SLACK = 5;
/** 화면의 위아래 끝에서 이만큼 안에 있으면 화면을 함께 움직인다 */
const EDGE = 56;

/** 그 줄을 담고 세로로 스크롤되는 상자. 창 안이면 창, 아니면 화면이다 */
function scrollerOf(row: Element): Element | Window {
  for (let el = row.parentElement; el && el !== document.body; el = el.parentElement) {
    if (/auto|scroll/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight) {
      return el;
    }
  }
  return window;
}

/** 그 자리에 있는 목록과, 몇 번째로 들어갈지. */
function spotAt(x: number, y: number, id: string): Spot | null {
  const list = document
    .elementsFromPoint(x, y)
    .map((el) => el.closest<HTMLElement>("[data-drop-list]"))
    .find((el) => el !== null);
  if (!list?.dataset.dropList) return null;
  const others = [...list.querySelectorAll<HTMLElement>("[data-drag-id]")].filter(
    (el) => el.dataset.dragId !== id,
  );
  const before = others.findIndex((el) => {
    const box = el.getBoundingClientRect();
    return y < box.top + box.height / 2;
  });
  return { list: list.dataset.dropList, index: before === -1 ? others.length : before };
}

/**
 * 여러 목록 사이에서 줄을 끌어 옮긴다. 마우스, 손가락, 펜에서 모두 된다.
 * 목록에는 data-drop-list, 줄에는 data-drag-id를 달고, 끌기 시작할 곳의 onPointerDown에 start를 단다.
 * 끄는 도중에 Esc를 누르면 그만둔다.
 */
export function useDragLists(onDrop: (id: string, to: Spot) => void) {
  const [drag, setDrag] = useState<Drag | null>(null);
  const drop = useRef(onDrop);
  useEffect(() => {
    drop.current = onDrop;
  }, [onDrop]);
  // 끄는 중에 화면이 사라지면 남은 것을 치운다
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => () => stop.current?.(), []);
  /** 끌고 난 뒤에 따라오는 누름(click)을 한 번 무시한다 */
  const moved = useRef(false);

  const start = (id: string) => (event: ReactPointerEvent<HTMLElement>) => {
    if (event.button !== 0) return;
    const row = event.currentTarget.closest<HTMLElement>("[data-drag-id]") ?? event.currentTarget;
    const box = row.getBoundingClientRect();
    const [fromX, fromY] = [event.clientX, event.clientY];
    const [dx, dy] = [fromX - box.left, fromY - box.top];
    const { pointerId } = event;
    const scroller = scrollerOf(row);
    let going = false;
    let to: Spot | null = null;
    moved.current = false;

    const onMove = (move: PointerEvent) => {
      if (move.pointerId !== pointerId) return;
      if (move.buttons === 0) return finish(false); // 단추를 놓은 것을 놓쳤다
      const [x, y] = [move.clientX, move.clientY];
      if (!going && Math.hypot(x - fromX, y - fromY) < SLACK) return;
      going = true;
      moved.current = true;
      move.preventDefault();
      if (y < EDGE) scroller.scrollBy(0, -14);
      else if (y > window.innerHeight - EDGE) scroller.scrollBy(0, 14);
      to = spotAt(x, y, id);
      setDrag({ id, left: x - dx, top: y - dy, width: box.width, to });
    };
    const finish = (dropped: boolean) => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      window.removeEventListener("keydown", onKey, true);
      document.body.style.userSelect = "";
      stop.current = null;
      setDrag(null);
      // 따라오는 누름까지만 무시한다. 그대로 두면 키보드로 누른 것까지 무시한다
      window.setTimeout(() => {
        moved.current = false;
      });
      if (dropped && going && to) drop.current(id, to);
    };
    const onUp = (up: PointerEvent) => up.pointerId === pointerId && finish(true);
    const onCancel = () => finish(false);
    const onKey = (key: KeyboardEvent) => {
      if (key.key !== "Escape" || !going) return;
      key.stopPropagation(); // 뒤에 있는 창까지 닫히지 않게 한다
      finish(false);
    };
    document.body.style.userSelect = "none";
    window.addEventListener("pointermove", onMove, { passive: false });
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    window.addEventListener("keydown", onKey, true);
    stop.current = onCancel;
  };

  return { drag, start, moved };
}
