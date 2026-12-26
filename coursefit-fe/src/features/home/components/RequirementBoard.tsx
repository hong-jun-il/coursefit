"use client";

import { AnimatePresence } from "motion/react";
import { Fragment, useState, type ReactNode } from "react";
import { CountUp, Fill, Track } from "@/components/ui";
import type { BreakdownRow, HomeView } from "@/types/home";
import { cn } from "@/utils/cn";
import { credits } from "@/utils/format";
import { CertificationModal } from "./CertificationModal";
import { MissingCourses } from "./MissingCourses";

/** 평점 만점 (4.5점제) */
const GPA_MAX = 4.5;
/** 묶음마다의 색: 1트랙, 2트랙, 교양, 자유선택. 진한 색은 이수, 연한 색은 이번 학기 (클래스 이름을 그대로 적어야 만들어진다) */
const TONES = [
  {
    dot: "bg-req1",
    bar: "bg-req1",
    soft: "bg-req1-soft",
    ring: "stroke-req1",
    ringSoft: "stroke-req1-soft",
  },
  {
    dot: "bg-req2",
    bar: "bg-req2",
    soft: "bg-req2-soft",
    ring: "stroke-req2",
    ringSoft: "stroke-req2-soft",
  },
  {
    dot: "bg-req3",
    bar: "bg-req3",
    soft: "bg-req3-soft",
    ring: "stroke-req3",
    ringSoft: "stroke-req3-soft",
  },
  {
    dot: "bg-req4",
    bar: "bg-req4",
    soft: "bg-req4-soft",
    ring: "stroke-req4",
    ringSoft: "stroke-req4-soft",
  },
];

const ratio = (value: number, max: number) => `${Math.max(0, Math.min(100, (value / max) * 100))}%`;

/** 동그라미의 반지름, 굵기, 묶음 사이의 틈 */
const R = 93;
const STROKE = 26;
const GAP = 9;
const AROUND = 2 * Math.PI * R;

type Row = BreakdownRow & { tone: (typeof TONES)[number]; title: string; sub: string };

/** 트랙의 이름("1트랙 모바일소프트웨어트랙")은 차례와 이름으로 나눠 적고, 교양과 자유선택은 이름만 적는다. */
function rowsOf(breakdown: BreakdownRow[]): Row[] {
  let track = 0;
  return breakdown.map((row) => {
    if (row.kind === "track") {
      track += 1;
      const [, order, name] = /^(\d트랙)\s+(.+)$/.exec(row.name) ?? [];
      return {
        ...row,
        tone: TONES[track - 1] ?? TONES[1],
        title: order ?? row.name,
        sub: name ?? "",
      };
    }
    return { ...row, tone: row.kind === "liberal" ? TONES[2] : TONES[3], title: row.name, sub: "" };
  });
}

/** 130학점을 동그라미 하나로: 묶음마다 기준 학점만큼 자리를 차지하고, 채운 만큼 칠해진다. */
function Donut({ rows, required }: { rows: Row[]; required: number }) {
  const usable = AROUND - GAP * rows.length;
  const total = rows.reduce((sum, row) => sum + row.required, 0) || required;
  const arcs = rows.map((row, i) => {
    const before = rows.slice(0, i).reduce((sum, prev) => sum + prev.required, 0);
    return { length: (row.required / total) * usable, offset: (before / total) * usable + GAP * i };
  });
  const ring = (length: number, offset: number, className: string, key: string) => (
    <circle
      key={key}
      cx="106"
      cy="106"
      r={R}
      fill="none"
      strokeWidth={STROKE}
      strokeDasharray={`${length} ${AROUND - length}`}
      strokeDashoffset={-offset}
      className={className}
    />
  );
  return (
    <svg
      width="212"
      height="212"
      viewBox="0 0 212 212"
      aria-hidden="true"
      className="block -rotate-[88deg]"
    >
      {rows.flatMap((row, i) => {
        const { length, offset } = arcs[i];
        const done = Math.min(1, row.earned / row.required);
        const soon = Math.min(1, (row.earned + row.in_progress) / row.required);
        return [
          ring(length, offset, "stroke-donut", `${row.name}-base`),
          ring(length * soon, offset, row.tone.ringSoft, `${row.name}-soon`),
          ring(length * done, offset, row.tone.ring, `${row.name}-done`),
        ];
      })}
    </svg>
  );
}

function Tile({
  label,
  status,
  good = false,
  children,
}: {
  label: string;
  status: string;
  good?: boolean;
  children: ReactNode;
}) {
  return (
    <li className="bg-surface flex min-w-0 flex-col gap-2 rounded-2xl px-[18px] pt-3.5 pb-4">
      <span className="flex items-baseline justify-between gap-2">
        <span className="text-body text-sm font-bold">{label}</span>
        <span className={cn("text-[13px] font-bold", good ? "text-success-deep" : "text-body")}>
          {status}
        </span>
      </span>
      {children}
    </li>
  );
}

/**
 * 데스크톱 홈의 졸업요건 (시안 8a): 교과 학점을 동그라미 하나로 모으고, 오른쪽에 묶음마다의 진행을 적는다.
 * 아래에는 비교과 포인트, 평점, 트랙 졸업 인증을 나란히 둔다. 숫자의 뜻은 휴대폰의 졸업요건 카드와 같다.
 */
export function RequirementBoard({
  requirements,
  breakdown,
}: Pick<HomeView, "requirements" | "breakdown">) {
  const { credits: total, points, gpa, certs } = requirements;
  const left = total.left ?? Math.max(0, total.required - total.earned);
  const pointsLeft = Math.max(0, points.required - points.earned);
  // 담아 둔 프로그램의 포인트는 남은 만큼까지만 막대에 잇는다
  const pointsSaved = Math.min(points.saved, pointsLeft);
  const rows = rowsOf(breakdown);
  const [certOpen, setCertOpen] = useState(false);
  return (
    <section className="flex min-w-0 flex-col rounded-[20px] bg-white px-6 pt-[22px] pb-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[17px] font-extrabold tracking-[-0.02em]">졸업요건</h2>
        <div className="text-body flex gap-3.5 text-[13px] font-semibold">
          <span className="flex items-center gap-1.5">
            <span className="bg-legend size-2.5 rounded-[3px]" />
            이수
          </span>
          <span className="flex items-center gap-1.5">
            <span className="bg-legend-soft size-2.5 rounded-[3px]" />
            이번 학기
          </span>
        </div>
      </div>
      <div className="grid grid-cols-[212px_minmax(0,1fr)] items-center gap-10 pt-[18px] pr-1 pb-6 pl-2">
        <div
          role="img"
          aria-label={`교과 ${total.required}학점 중 ${credits(total.earned)}학점 이수`}
          className="relative size-[212px] flex-none"
        >
          <Donut rows={rows} required={total.required} />
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-[54px] leading-none font-extrabold tracking-[-0.05em] tabular-nums">
              <CountUp
                value={total.earned}
                decimals={Number.isInteger(total.earned) ? 0 : 1}
                format={credits}
              />
            </span>
            <span className="text-hint pt-0.5 text-[14.5px] font-bold">/ {total.required}학점</span>
            <span
              className={cn(
                "pt-[7px] text-sm font-extrabold",
                left > 0 ? "text-primary-strong" : "text-success-deep",
              )}
            >
              {left > 0 ? `${credits(left)}학점 남음` : "충족 ✓"}
            </span>
          </div>
        </div>
        <ul className="grid gap-[15px]">
          {rows.map((row) => {
            const sum = row.earned + row.in_progress;
            const short = row.left ?? Math.max(0, row.required - sum);
            return (
              <li
                key={row.name}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-x-3 gap-y-2"
              >
                <div className="flex min-w-0 flex-col gap-px">
                  <span className="flex items-center gap-[7px]">
                    <span className={cn("size-[11px] flex-none rounded", row.tone.dot)} />
                    <span className="flex-none text-[15px] font-extrabold">{row.title}</span>
                    {row.sub && (
                      <span className="text-body truncate text-sm font-semibold">{row.sub}</span>
                    )}
                  </span>
                  <span className="text-hint pl-[18px] text-[13px] font-medium">
                    {row.kind === "free"
                      ? "전공·교양 구분 없이 채워요"
                      : row.parts.map((part, i) => (
                          <Fragment key={part.label}>
                            {i > 0 && " · "}
                            {/* 아직 못 채운 세부 요건은 빨갛게, 채운 것은 ✓로 구분한다 (휴대폰과 같다) */}
                            <span
                              className={cn(
                                "whitespace-nowrap",
                                !part.met && "text-danger font-bold",
                              )}
                            >
                              {part.label} {credits(part.earned)}/{credits(part.required)}
                              {part.met && " ✓"}
                            </span>
                          </Fragment>
                        ))}
                  </span>
                  <MissingCourses parts={row.parts} className="pl-[18px] text-[13px]" />
                </div>
                <div className="flex flex-col items-end whitespace-nowrap tabular-nums">
                  <span>
                    <span className="text-xl font-extrabold tracking-[-0.03em]">
                      {credits(sum)}
                    </span>
                    <span className="text-hint text-sm font-semibold">
                      {" "}
                      / {credits(row.required)}
                    </span>
                  </span>
                  <span
                    className={cn(
                      "text-[13px] font-bold",
                      short > 0 ? "text-body" : "text-success-deep",
                    )}
                  >
                    {short > 0 ? `${credits(short)}학점 남음` : "충족 ✓"}
                  </span>
                </div>
                <Track
                  label={`${row.name} ${credits(row.required)}학점 중 ${credits(sum)}학점`}
                  className="bg-donut col-span-2 flex h-2 overflow-hidden rounded-full"
                >
                  <Fill size={ratio(row.earned, row.required)} className={row.tone.bar} />
                  <Fill
                    size={ratio(Math.min(row.in_progress, row.required - row.earned), row.required)}
                    delay={0.15}
                    className={row.tone.soft}
                  />
                </Track>
              </li>
            );
          })}
        </ul>
      </div>
      <ul className={cn("grid gap-3", certs ? "grid-cols-3" : "grid-cols-2")}>
        <Tile
          label="비교과"
          status={pointsLeft > 0 ? `${pointsLeft}P 남음` : "충족 ✓"}
          good={pointsLeft === 0}
        >
          <span className="leading-none">
            <span className="text-[26px] font-extrabold tracking-[-0.03em] tabular-nums">
              <CountUp value={points.earned} />
            </span>
            <span className="text-hint text-sm font-semibold">/{points.required}P</span>
          </span>
          <Track className="bg-track flex h-1.5 overflow-hidden rounded-full">
            <Fill size={ratio(points.earned, points.required)} className="bg-primary h-full" />
            {pointsSaved > 0 && (
              <Fill
                size={ratio(pointsSaved, points.required)}
                delay={0.15}
                className="bg-primary-light h-full"
              />
            )}
          </Track>
        </Tile>
        <Tile
          label="평점"
          status={
            gpa.value === null
              ? "성적 없음"
              : gpa.met
                ? "충족 ✓"
                : `${gpa.required.toFixed(1)} 미만`
          }
          good={gpa.value !== null && gpa.met}
        >
          <span className="leading-none">
            <span className="text-[26px] font-extrabold tracking-[-0.03em] tabular-nums">
              {gpa.value === null ? (
                "-"
              ) : (
                <CountUp value={gpa.value} decimals={2} format={(n) => n.toFixed(2)} />
              )}
            </span>
            <span className="text-hint text-sm font-semibold">/{GPA_MAX}</span>
          </span>
          <Track className="bg-track flex h-1.5 overflow-hidden rounded-full">
            <Fill
              size={gpa.value === null ? "0%" : ratio(gpa.value, GPA_MAX)}
              className={cn("h-full", gpa.met ? "bg-success" : "bg-primary")}
            />
          </Track>
        </Tile>
        {certs && (
          <li className="flex min-w-0">
            <button
              type="button"
              onClick={() => setCertOpen(true)}
              aria-haspopup="dialog"
              className="press bg-surface flex min-w-0 flex-1 items-center gap-2 rounded-2xl py-3.5 pr-3.5 pl-[18px] text-left"
            >
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="text-body text-sm font-bold">트랙 졸업 인증</span>
                <span
                  className={cn(
                    "text-[15px] leading-[1.35] font-bold break-keep",
                    certs.missing.length === 0 && "text-success-deep",
                  )}
                >
                  {certs.missing.length === 0
                    ? "통과 ✓"
                    : certs.submit_term.current
                      ? "이번 학기에 제출해요"
                      : `${certs.submit_term.year}학년 ${certs.submit_term.term}학기에 제출해요`}
                </span>
              </span>
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                className="text-hint flex-none"
              >
                <path d="M9.5 6l6 6-6 6" />
              </svg>
            </button>
          </li>
        )}
      </ul>
      <AnimatePresence>
        {certs && certOpen && (
          <CertificationModal certs={certs} onClose={() => setCertOpen(false)} />
        )}
      </AnimatePresence>
    </section>
  );
}
