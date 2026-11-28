"use client";

import { motion } from "motion/react";
import type { ReactNode } from "react";
import { cn } from "@/utils/cn";

type Props = {
  /** 왼쪽 번호 (추천 순서) */
  index?: number;
  title: string;
  subtitle?: ReactNode;
  selected: boolean;
  onToggle: () => void;
  disabled?: boolean;
  /** 제목 줄 아래에 붙는 설명이나 배지 */
  children?: ReactNode;
};

/** "담기 / 담음 ✓" 버튼이 달린 카드. 여러 개를 담아 비교하는 목록에 쓴다. */
export function PickCard({
  index,
  title,
  subtitle,
  selected,
  onToggle,
  disabled,
  children,
}: Props) {
  return (
    <div
      className={cn(
        "flex flex-col gap-2 rounded-[18px] border-[1.5px] px-[18px] py-3.5",
        selected ? "border-primary bg-primary-soft" : "border-line bg-white",
      )}
    >
      <div className="flex items-center gap-2">
        {index !== undefined && (
          <span className="border-line text-muted flex size-[22px] flex-none items-center justify-center rounded-md border bg-white text-xs font-extrabold">
            {index}
          </span>
        )}
        <span className="flex min-w-0 flex-1 flex-col gap-px">
          <span className="text-[16.5px] leading-snug font-bold">{title}</span>
          {subtitle && <span className="text-hint text-[12.5px]">{subtitle}</span>}
        </span>
        <motion.button
          type="button"
          whileTap={disabled ? undefined : { scale: 0.96 }}
          transition={{ duration: 0.15 }}
          aria-pressed={selected}
          aria-label={`${title} ${selected ? "담음" : "담기"}`}
          disabled={disabled}
          onClick={onToggle}
          className={cn(
            "flex h-11 flex-none items-center rounded-xl px-3.5 text-[13.5px] font-bold disabled:opacity-40",
            selected ? "bg-primary text-white" : "bg-primary-soft text-primary-strong",
          )}
        >
          {selected ? "담음 ✓" : "담기"}
        </motion.button>
      </div>
      {children}
    </div>
  );
}
