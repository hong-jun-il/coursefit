"use client";

import { motion } from "motion/react";
import type { BreakdownRow, HomeView } from "@/types/home";
import { cn } from "@/utils/cn";
import { credits } from "@/utils/format";
import { shortUnitName } from "@/utils/korean";
import { HomeCard } from "./HomeCard";

type Tone = "muted" | "success" | "warn" | "danger";
const TONE: Record<Tone, string> = {
  muted: "text-muted",
  success: "text-success",
  warn: "text-warn",
  danger: "text-danger",
};

const ratio = (value: number, max: number) => `${Math.max(0, Math.min(100, (value / max) * 100))}%`;

/** 졸업요건 한 가지: 이름, 큰 숫자, 막대, 상태 한 줄. */
function Tile({
  label,
  value,
  suffix,
  width,
  status,
  tone,
}: {
  label: string;
  value: string;
  suffix: string;
  width: string;
  status: string;
  tone: Tone;
}) {
  return (
    <li className="bg-surface flex flex-col gap-1.5 rounded-[14px] px-3.5 py-3">
      <span className="text-muted text-[12.5px] font-semibold">{label}</span>
      <span className="text-xl font-extrabold tracking-[-0.02em] tabular-nums">
        {value}
        <span className="text-hint text-xs font-semibold">{suffix}</span>
      </span>
      <div className="bg-track h-[5px] overflow-hidden rounded-full">
        <motion.div
          className={cn("h-full rounded-full", tone === "success" ? "bg-success" : "bg-primary")}
          initial={{ width: 0 }}
          animate={{ width }}
          transition={{ duration: 0.5, ease: "easeOut" }}
        />
      </div>
      <span className={cn("text-[12.5px] font-bold", TONE[tone])}>{status}</span>
    </li>
  );
}

/** 교과 학점을 채우는 묶음 한 줄: 이수한 만큼 진하게, 이번 학기 수강분은 연하게. */
function Breakdown({ row }: { row: BreakdownRow }) {
  const name = row.kind === "track" ? shortUnitName(row.name) : row.name;
  const total = row.earned + row.in_progress;
  const detail =
    row.kind === "free"
      ? "전공·교양 구분 없이 채워요"
      : row.parts
          .map((p) => `${p.label} ${credits(p.earned)}/${credits(p.required)}${p.met ? " ✓" : ""}`)
          .join(" · ");
  return (
    <li className="flex flex-col gap-1.5">
      <div className="flex justify-between gap-3 text-sm">
        <span className="font-semibold">{name}</span>
        <span className="text-muted font-bold tabular-nums">
          {credits(total)} / {credits(row.required)}
        </span>
      </div>
      <div
        role="img"
        aria-label={`${name} ${credits(row.required)}학점 중 ${credits(total)}학점`}
        className="bg-track flex h-[7px] overflow-hidden rounded-full"
      >
        <motion.div
          className="bg-primary"
          initial={{ width: 0 }}
          animate={{ width: ratio(row.earned, row.required) }}
          transition={{ duration: 0.5, ease: "easeOut" }}
        />
        <motion.div
          className="bg-primary-light"
          initial={{ width: 0 }}
          animate={{
            width: ratio(Math.min(row.in_progress, row.required - row.earned), row.required),
          }}
          transition={{ duration: 0.5, ease: "easeOut", delay: 0.15 }}
        />
      </div>
      <span className="text-hint text-[12.5px] leading-[1.45]">{detail}</span>
    </li>
  );
}

/** 졸업요건 진행 현황: 채워야 하는 요건들과, 교과 학점이 어떻게 나뉘는지. */
export function RequirementCard({
  requirements,
  breakdown,
}: Pick<HomeView, "requirements" | "breakdown">) {
  const { credits: total, points, gpa, certs } = requirements;
  const left = Math.max(0, total.required - total.earned);
  const pointsLeft = Math.max(0, points.required - points.earned);
  const count = certs ? 4 : 3;
  return (
    <HomeCard
      title="졸업요건"
      aside={<span className="text-muted text-[13px]">{count}가지를 모두 채워야 해요</span>}
    >
      <ul className="grid grid-cols-2 gap-2">
        <Tile
          label="교과"
          value={credits(total.earned)}
          suffix={`/${total.required}학점`}
          width={ratio(total.earned, total.required)}
          status={left > 0 ? `${credits(left)}학점 남음` : "충족 ✓"}
          tone={left > 0 ? "muted" : "success"}
        />
        <Tile
          label="비교과"
          value={String(points.earned)}
          suffix={`/${points.required}P`}
          width={ratio(points.earned, points.required)}
          status={pointsLeft > 0 ? `${pointsLeft}P 남음` : "충족 ✓"}
          tone={pointsLeft > 0 ? "muted" : "success"}
        />
        {gpa.value === null ? (
          <Tile
            label="평점"
            value="-"
            suffix={` · 기준 ${gpa.required.toFixed(1)} 이상`}
            width="0%"
            status="아직 성적이 없어요"
            tone="muted"
          />
        ) : (
          <Tile
            label="평점"
            value={gpa.value.toFixed(2)}
            suffix={` · 기준 ${gpa.required.toFixed(1)} 이상`}
            width={gpa.met ? "100%" : ratio(gpa.value, gpa.required)}
            status={gpa.met ? "충족 ✓" : "기준에 못 미쳐요"}
            tone={gpa.met ? "success" : "danger"}
          />
        )}
        {certs && (
          <Tile
            label="트랙 졸업 인증"
            value={String(certs.done)}
            suffix={`/${certs.total}개 트랙`}
            width={ratio(certs.done, certs.total)}
            status={
              certs.missing.length === 0
                ? "충족 ✓"
                : certs.total > 1
                  ? `${certs.missing.join("·")}트랙 미제출`
                  : "미제출"
            }
            tone={certs.missing.length === 0 ? "success" : "warn"}
          />
        )}
      </ul>
      {breakdown.length > 0 && (
        <>
          <hr className="border-surface-2" />
          <h3 className="text-muted text-sm font-bold">
            교과 {total.required}학점은 이렇게 채워요
          </h3>
          <ul className="flex flex-col gap-3.5">
            {breakdown.map((row) => (
              <Breakdown key={row.name} row={row} />
            ))}
          </ul>
          <div className="text-muted flex gap-3 text-xs">
            <span className="flex items-center gap-1">
              <span className="bg-primary size-2 rounded-sm" />
              이수
            </span>
            <span className="flex items-center gap-1">
              <span className="bg-primary-light size-2 rounded-sm" />
              이번 학기
            </span>
          </div>
        </>
      )}
    </HomeCard>
  );
}
