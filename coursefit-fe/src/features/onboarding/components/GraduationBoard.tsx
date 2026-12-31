"use client";

import { motion } from "motion/react";
import type { ReactNode } from "react";
import type { GraduationCheck } from "@/types/onboarding";
import { cn } from "@/utils/cn";
import { credits } from "@/utils/format";
import { shortUnitName } from "@/utils/korean";

type Amount = { earned: number; inProgress: number; required: number; unit: string };

/** 막대에서 차지하는 비율(%). 기준을 넘긴 몫은 그리지 않는다. */
function shares({ earned, inProgress, required }: Amount) {
  const done = Math.min(100, (earned / required) * 100);
  return { done, now: Math.min(100 - done, (inProgress / required) * 100) };
}

/** 이수한 몫과 이수 중인 몫을 이어 그린 막대. */
function Bar({
  label,
  amount,
  className,
  doneText,
  nowText,
}: {
  label: string;
  amount: Amount;
  className: string;
  doneText?: ReactNode;
  nowText?: ReactNode;
}) {
  const { done, now } = shares(amount);
  const { earned, inProgress, required, unit } = amount;
  return (
    <div
      role="img"
      aria-label={`${label} ${required}${unit} 중 이수 ${credits(earned)}${unit}${
        inProgress > 0 ? `, 이수 중 ${credits(inProgress)}${unit}` : ""
      }`}
      className={cn(
        "bg-surface-2 flex overflow-hidden text-[14.5px] font-bold whitespace-nowrap",
        className,
      )}
    >
      <motion.div
        className="bg-primary flex items-center overflow-hidden text-white"
        initial={{ width: 0 }}
        animate={{ width: `${done}%` }}
        transition={{ duration: 0.5, ease: "easeOut" }}
      >
        {doneText && <span className="pl-3.5">{doneText}</span>}
      </motion.div>
      <motion.div
        className="bg-req1-soft text-primary-deep flex items-center justify-center overflow-hidden"
        initial={{ width: 0 }}
        animate={{ width: `${now}%` }}
        transition={{ duration: 0.5, ease: "easeOut", delay: 0.15 }}
      >
        {nowText}
      </motion.div>
    </div>
  );
}

function InProgress({ value }: { value: number }) {
  return (
    <span className="text-primary-strong text-sm font-bold whitespace-nowrap">
      이수 중 {credits(value)}
    </span>
  );
}

/** 총 이수학점 아래의 한 칸: 트랙, 교양, 비교과 포인트. */
function Item({ label, name, amount }: { label: string; name?: string; amount: Amount }) {
  return (
    <li className="border-line flex min-w-0 flex-1 flex-col justify-between gap-3 border-l px-6 first:border-l-0 first:pl-0 last:pr-0">
      <h3 className="text-[15px] font-bold break-keep">
        {label}
        {name && <span className="text-muted font-semibold"> {name}</span>}
      </h3>
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
          <span className="text-muted text-[15px] font-semibold whitespace-nowrap tabular-nums">
            <strong className="text-ink mr-[3px] text-[26px] font-bold tracking-[-0.03em]">
              {credits(amount.earned)}
            </strong>
            / {amount.required}
            {amount.unit}
          </span>
          {amount.inProgress > 0 && <InProgress value={amount.inProgress} />}
        </div>
        <Bar label={label} amount={amount} className="h-2 rounded-[3px]" />
      </div>
    </li>
  );
}

/**
 * 데스크톱의 졸업요건 확인 결과: 총 이수학점을 굵은 막대로 크게, 트랙·교양·비교과는 그 아래에 나란히.
 * 이수한 학점과 이번 학기에 이수 중인 학점을 더하지 않고 따로 적는다 (제목의 학점과 맞는다).
 */
export function GraduationBoard({ check }: { check: GraduationCheck }) {
  const total: Amount = {
    earned: check.total.earned,
    inProgress: check.total.in_progress,
    required: check.total.required ?? 130,
    unit: "학점",
  };
  const { done, now } = shares(total);
  // 막대 조각이 좁으면 글자가 잘리므로 막대 안에 적지 않는다
  const doneFits = done >= 12;
  const nowFits = now >= 9;
  return (
    <div className="flex flex-col gap-7">
      <div className="flex flex-col gap-3.5">
        <div className="flex items-baseline gap-3.5">
          <h2 className="text-lg font-bold">총 이수학점</h2>
          <span className="text-muted text-[17px] font-semibold tabular-nums">
            <strong className="text-ink mr-[5px] text-[40px] leading-none font-bold tracking-[-0.04em]">
              {credits(total.earned)}
            </strong>
            / {total.required}학점
          </span>
          {total.inProgress > 0 && !nowFits && <InProgress value={total.inProgress} />}
        </div>
        <Bar
          label="총 이수학점"
          amount={total}
          className="h-9 rounded-md"
          doneText={doneFits && `이수 ${credits(total.earned)}`}
          nowText={total.inProgress > 0 && nowFits && `이수 중 ${credits(total.inProgress)}`}
        />
      </div>
      <ul className="flex">
        {check.tracks.map((t) => (
          <Item
            key={t.slot}
            label={check.tracks.length > 1 ? `${t.slot}트랙` : "전공"}
            name={shortUnitName(t.name)}
            amount={{
              earned: t.subtotal.earned,
              inProgress: t.subtotal.in_progress,
              required: t.subtotal.required ?? 39,
              unit: "학점",
            }}
          />
        ))}
        {check.liberal && (
          <Item
            label="교양"
            amount={{
              earned: check.liberal.total.earned,
              inProgress: check.liberal.total.in_progress,
              required: check.liberal.total.required ?? 31,
              unit: "학점",
            }}
          />
        )}
        <Item
          label="비교과 포인트"
          amount={{
            earned: check.points.earned,
            inProgress: 0,
            required: check.points.required,
            unit: "P",
          }}
        />
      </ul>
    </div>
  );
}
