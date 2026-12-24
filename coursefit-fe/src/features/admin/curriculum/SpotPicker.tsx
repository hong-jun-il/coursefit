"use client";

import type { PlanSpot } from "@/types/admin";
import { cn } from "@/utils/cn";
import { pickedRow } from "../components/parts";
import { HALVES, sameSpot, spotName, YEARS } from "./plan";

/** 학년과 학기 여덟 칸 가운데 하나를 고른다 (시안 A2-3). 위 줄이 1학기, 아래 줄이 2학기다. */
export function SpotPicker({
  value,
  onChange,
  autoFocus = false,
}: {
  value: PlanSpot;
  onChange: (spot: PlanSpot) => void;
  /** 뜨자마자 고른 칸에 초점을 둘지 */
  autoFocus?: boolean;
}) {
  return (
    <div role="radiogroup" aria-label="학기" className="grid grid-cols-4 gap-1">
      {HALVES.flatMap((term) =>
        YEARS.map((year) => {
          const spot = { year, term };
          const on = sameSpot(spot, value);
          return (
            <button
              key={spotName(spot)}
              type="button"
              role="radio"
              aria-checked={on}
              autoFocus={autoFocus && on}
              aria-label={`${year}학년 ${term}학기`}
              onClick={() => onChange(spot)}
              className={cn(
                "press flex h-[34px] items-center justify-center rounded-lg text-[13px] tabular-nums",
                on ? cn(pickedRow, "text-primary-deep font-bold") : "bg-surface font-semibold",
              )}
            >
              {spotName(spot)}
            </button>
          );
        }),
      )}
    </div>
  );
}
