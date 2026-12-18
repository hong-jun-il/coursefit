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
  /** 오른쪽 끝에 따로 눌리는 것 ("자세히 ›"). 카드가 버튼이라 안에 넣지 않고 위에 겹친다 */
  aside?: ReactNode;
  /** 데스크톱에서 여러 칸으로 놓는 큰 카드 (시안 8j). 동그라미가 오른쪽 위로 간다 */
  big?: boolean;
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
  aside,
  big = false,
}: Props) {
  const check = (
    <motion.span
      aria-hidden
      // 이미 고른 카드가 화면을 열 때 튀지 않게 한다
      initial={false}
      animate={{ scale: selected ? [0.8, 1] : 1 }}
      transition={{ duration: 0.18 }}
      className={cn(
        "flex size-6 flex-none items-center justify-center rounded-full border-[1.5px] text-[13px] font-extrabold text-white",
        selected ? "border-primary bg-primary" : "border-line-strong bg-white",
        big && "lg:absolute lg:top-5 lg:right-5 lg:size-7 lg:border-2",
      )}
    >
      {selected ? "✓" : ""}
    </motion.span>
  );
  const card = (
    <motion.button
      type="button"
      whileTap={disabled || aside ? undefined : { scale: 0.96 }}
      transition={{ duration: 0.15 }}
      role={role}
      aria-checked={selected}
      disabled={disabled}
      onClick={onSelect}
      className={cn(
        "flex min-h-[60px] w-full items-center gap-3 rounded-2xl border-[1.5px] py-3 pl-[18px] text-left",
        big &&
          "lg:relative lg:h-full lg:min-h-[132px] lg:items-start lg:rounded-[20px] lg:border-2 lg:py-[26px] lg:pr-[60px] lg:pl-[26px]",
        aside ? "pr-[84px]" : "pr-[18px]",
        selected ? "border-primary bg-primary-soft" : "border-line bg-white",
        // 고를 수 없는 카드는 떠오르지 않는다
        disabled
          ? "opacity-50"
          : aside
            ? "transition-[border-color,background-color] duration-200"
            : lift,
        !disabled && !selected && "group-hover:border-line-strong hover:border-line-strong",
      )}
    >
      {/* 오른쪽에 따로 눌리는 것이 있으면 동그라미를 왼쪽에 두어 서로 떨어뜨린다 */}
      {aside ? check : leading}
      <span className={cn("flex min-w-0 flex-1 flex-col gap-0.5", big && "lg:gap-1")}>
        <span
          className={cn(
            "text-base leading-snug font-bold",
            big && "lg:text-[21px] lg:font-extrabold lg:tracking-[-0.03em]",
            aside && leading ? "flex items-center gap-2" : undefined,
            selected ? "text-primary-deep" : "text-ink",
          )}
        >
          {aside && leading}
          {title}
        </span>
        {description && (
          <span
            className={cn(
              "text-hint text-[13px] leading-snug wrap-anywhere break-keep",
              big && "lg:text-body lg:text-[15px] lg:font-medium",
            )}
          >
            {description}
          </span>
        )}
        {footer}
      </span>
      {!aside && check}
    </motion.button>
  );
  if (!aside) return card;
  return (
    // 떠오르고 눌리는 움직임은 바깥에 주어, 겹쳐 둔 것도 카드와 함께 움직이게 한다
    <motion.div
      whileTap={disabled ? undefined : { scale: 0.96 }}
      transition={{ duration: 0.15 }}
      className={cn("group relative rounded-2xl", disabled ? undefined : lift)}
    >
      {card}
      <div className="absolute inset-y-0 right-[18px] flex items-center">{aside}</div>
    </motion.div>
  );
}
