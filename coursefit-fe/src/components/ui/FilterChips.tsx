"use client";

import { cn } from "@/utils/cn";

type Option<T extends string> = { id: T; label: string };

/** 목록을 거르는 알약 버튼 줄. 하나만 고를 수 있다. 기본은 한 줄로 두고 옆으로 넘기며, wrap이면 여러 줄로 접는다. */
export function FilterChips<T extends string>({
  label,
  options,
  value,
  onChange,
  wrap = false,
  className,
}: {
  /** 화면 낭독기에 읽어 줄 묶음 이름 */
  label: string;
  options: Option<T>[];
  value: T;
  onChange: (value: T) => void;
  /** 한 줄에 다 안 들어갈 때 옆으로 넘기지 않고 다음 줄로 접는다 */
  wrap?: boolean;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn("flex gap-1.5", wrap ? "flex-wrap" : "overflow-x-auto", className)}
    >
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          aria-pressed={option.id === value}
          onClick={() => onChange(option.id)}
          className={cn(
            "h-9 flex-none rounded-full px-3 text-[13.5px] font-bold whitespace-nowrap transition-colors duration-200",
            option.id === value ? "bg-ink text-white" : "bg-surface text-muted",
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
