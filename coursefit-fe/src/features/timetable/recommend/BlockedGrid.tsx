"use client";

import { useRef, type PointerEvent } from "react";
import { cn } from "@/utils/cn";

const DAYS = ["월", "화", "수", "목", "금"];
/** 고를 수 있는 시간: 9시부터 밤 10시까지 한 시간씩 */
export const HOURS = Array.from({ length: 13 }, (_, i) => 9 + i);

export const cellKey = (day: number, hour: number) => `${day}-${hour}`;

/**
 * 빼고 싶은 요일·시간을 고르는 표 (시안 5g, 8f). 칸을 누르거나 끌어서 고르고, 요일을 누르면 그 요일을 통째로 뺀다.
 * 시안의 "이미 일정이 있어요" 칸은 일정을 넣는 기능이 없어 두지 않았다.
 */
export function BlockedGrid({
  value,
  onChange,
}: {
  value: string[];
  /** 앞의 값을 받아 다음 값을 만든다. 빠르게 끌면 화면이 다시 그려지기 전에 여러 칸이 바뀌기 때문이다 */
  onChange: (update: (previous: string[]) => string[]) => void;
}) {
  // 끌기 시작한 칸이 꺼져 있었으면 켜고, 켜져 있었으면 끈다
  const drag = useRef<boolean | null>(null);
  const picked = new Set(value);

  const set = (key: string, on: boolean) =>
    onChange((previous) =>
      previous.includes(key) === on
        ? previous
        : on
          ? [...previous, key]
          : previous.filter((k) => k !== key),
    );
  const keyAt = (event: PointerEvent) =>
    document
      .elementFromPoint(event.clientX, event.clientY)
      ?.closest<HTMLElement>("[data-cell]")
      ?.getAttribute("data-cell") ?? null;
  const down = (event: PointerEvent) => {
    const key = keyAt(event);
    if (!key) return;
    drag.current = !picked.has(key);
    set(key, drag.current);
  };
  const move = (event: PointerEvent) => {
    const key = drag.current === null ? null : keyAt(event);
    if (key && drag.current !== null) set(key, drag.current);
  };
  const up = () => {
    drag.current = null;
  };
  const toggleDay = (day: number) => {
    const keys = HOURS.map((hour) => cellKey(day, hour));
    onChange((previous) =>
      keys.every((key) => previous.includes(key))
        ? previous.filter((k) => !keys.includes(k))
        : [...new Set([...previous, ...keys])],
    );
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-[22px_repeat(5,minmax(0,1fr))] gap-1 lg:grid-cols-[26px_repeat(5,minmax(0,1fr))]">
        <span />
        {DAYS.map((label, day) => {
          const all = HOURS.every((hour) => picked.has(cellKey(day, hour)));
          return (
            <span key={label} className="flex justify-center pb-1">
              <button
                type="button"
                aria-pressed={all}
                aria-label={`${label}요일 전체 빼기`}
                onClick={() => toggleDay(day)}
                className={cn(
                  "press size-[38px] rounded-full border-[1.5px] text-[14.5px] font-extrabold transition-colors duration-200",
                  all
                    ? "border-muted bg-muted text-white"
                    : "border-primary text-primary-strong bg-white",
                )}
              >
                {label}
              </button>
            </span>
          );
        })}
      </div>
      <div
        role="group"
        aria-label="빼고 싶은 시간"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerLeave={up}
        onPointerCancel={up}
        className="grid touch-none grid-cols-[22px_repeat(5,minmax(0,1fr))] gap-1 select-none lg:grid-cols-[26px_repeat(5,minmax(0,1fr))]"
      >
        {HOURS.map((hour) => (
          <div key={hour} className="contents">
            <span className="text-hint text-xs leading-[34px] font-semibold">
              {hour > 12 ? hour - 12 : hour}
            </span>
            {DAYS.map((label, day) => {
              const key = cellKey(day, hour);
              const on = picked.has(key);
              return (
                <button
                  key={key}
                  type="button"
                  data-cell={key}
                  aria-pressed={on}
                  aria-label={`${label}요일 ${hour}시`}
                  // 누르기와 끌기는 위의 포인터 이벤트가 맡는다. 키보드로 고를 때만 여기서 바꾼다
                  onKeyDown={(event) => {
                    if (event.key === " " || event.key === "Enter") {
                      event.preventDefault();
                      set(key, !on);
                    }
                  }}
                  className={cn(
                    "h-[34px] rounded-md transition-colors duration-150",
                    on ? "bg-pick-off" : "bg-pick",
                  )}
                />
              );
            })}
          </div>
        ))}
      </div>
      <div className="text-muted flex flex-wrap gap-x-4 gap-y-1.5 text-[13px] font-medium">
        <span className="flex items-center gap-1.5">
          <span aria-hidden="true" className="bg-pick size-3.5 rounded" />
          들을 수 있어요
        </span>
        <span className="flex items-center gap-1.5">
          <span aria-hidden="true" className="bg-pick-off size-3.5 rounded" />
          빼고 싶어요
        </span>
      </div>
    </div>
  );
}
