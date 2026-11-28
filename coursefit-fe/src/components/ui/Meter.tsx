"use client";

import { motion } from "motion/react";
import { cn } from "@/utils/cn";

type Props = {
  label: string;
  /** 이수한 양 */
  earned: number;
  /** 이번 학기 신청분 */
  inProgress?: number;
  required: number;
  unit: string;
  /** 숫자만으로 채워지지 않는 요건(다른 과목으로 인정 등)을 충족으로 표시할 때 */
  met?: boolean;
};

/** 요건 한 줄: 이름, 얻은 값 / 필요한 값, 막대(이수 + 이번 학기 신청). */
export function Meter({ label, earned, inProgress = 0, required, unit, met }: Props) {
  const total = earned + inProgress;
  const done = met ?? total >= required;
  const width = (v: number) => `${Math.min(100, (v / required) * 100)}%`;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex justify-between gap-3 text-sm">
        <span className="font-semibold">{label}</span>
        <span className={cn("font-bold tabular-nums", done ? "text-success-deep" : "text-ink")}>
          {total} / {required}
          {unit}
        </span>
      </div>
      <div
        role="img"
        aria-label={`${label} ${required}${unit} 중 ${total}${unit}`}
        className="bg-surface-2 flex h-1.5 overflow-hidden rounded-full"
      >
        <motion.div
          className="bg-primary"
          initial={{ width: 0 }}
          animate={{ width: width(earned) }}
          transition={{ duration: 0.5, ease: "easeOut" }}
        />
        <motion.div
          className="bg-progress"
          initial={{ width: 0 }}
          animate={{ width: width(Math.min(inProgress, required - earned)) }}
          transition={{ duration: 0.5, ease: "easeOut", delay: 0.15 }}
        />
      </div>
    </div>
  );
}
