"use client";

import { motion } from "motion/react";
import type { ReactNode } from "react";
import { cn } from "@/utils/cn";
import { lift } from "./lift";

type Props = {
  selected: boolean;
  onSelect: () => void;
  title: ReactNode;
  description?: ReactNode;
  /** 제목 왼쪽에 붙는 순위·번호 같은 작은 표시 */
  leading?: ReactNode;
  /** 설명 아래에 붙는 배지나 추가 줄 */
  footer?: ReactNode;
  disabled?: boolean;
  /** 여러 개를 고르는 목록이면 checkbox, 하나만 고르면 radio */
  role?: "radio" | "checkbox";
};

/** 고를 수 있는 카드. 시안의 선택지(희망 진로, 트랙 후보, 테스트 답)에 공통으로 쓴다. */
export function OptionCard({
  selected,
  onSelect,
  title,
  description,
  leading,
  footer,
  disabled,
  role = "radio",
}: Props) {
  return (
    <motion.button
      type="button"
      whileTap={disabled ? undefined : { scale: 0.98 }}
      transition={{ duration: 0.15 }}
      role={role}
      aria-checked={selected}
      disabled={disabled}
      onClick={onSelect}
      className={cn(
        "flex min-h-[60px] w-full items-center gap-3 rounded-2xl border-[1.5px] px-[18px] py-3 text-left",
        selected ? "border-primary bg-primary-soft" : "border-line bg-white",
        // 고를 수 없는 카드는 떠오르지 않는다
        disabled ? "opacity-50" : lift,
        !disabled && !selected && "hover:border-line-strong",
      )}
    >
      {leading}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span
          className={cn(
            "text-base leading-snug font-bold",
            selected ? "text-primary-deep" : "text-ink",
          )}
        >
          {title}
        </span>
        {description && <span className="text-hint text-[13px] leading-snug">{description}</span>}
        {footer}
      </span>
      <motion.span
        aria-hidden
        animate={{ scale: selected ? [0.8, 1] : 1 }}
        transition={{ duration: 0.18 }}
        className={cn(
          "flex size-6 flex-none items-center justify-center rounded-full border-[1.5px] text-[13px] font-extrabold text-white",
          selected ? "border-primary bg-primary" : "border-line-strong bg-white",
        )}
      >
        {selected ? "✓" : ""}
      </motion.span>
    </motion.button>
  );
}
