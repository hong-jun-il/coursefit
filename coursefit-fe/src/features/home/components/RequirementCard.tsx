"use client";

import { AnimatePresence } from "motion/react";
import { Fragment, useState, type ReactNode } from "react";
import { CountUp, Fill, Track } from "@/components/ui";
import type { BreakdownRow, HomeView } from "@/types/home";
import { cn } from "@/utils/cn";
import { credits } from "@/utils/format";
import { shortUnitName } from "@/utils/korean";
import { CertificationModal } from "./CertificationModal";
import { HomeCard } from "./HomeCard";

type Tone = "muted" | "success" | "warn" | "danger";
const TONE: Record<Tone, string> = {
  muted: "text-muted",
  success: "text-success",
  warn: "text-warn",
  danger: "text-danger",
};

/** 평점 만점 (4.5점제) */
const GPA_MAX = 4.5;

const ratio = (value: number, max: number) => `${Math.max(0, Math.min(100, (value / max) * 100))}%`;

/** 졸업요건 한 가지: 이름, 큰 숫자, 막대, 상태 한 줄. 앞으로 채워질 몫은 막대에 연하게 잇는다. */
function Tile({
  label,
  value,
  suffix,
  width,
  extraWidth,
  status,
  extra,
  tone,
}: {
  label: string;
  value: ReactNode;
  suffix: string;
  width: string;
  /** 아직 받지 않았지만 예정된 몫의 너비 */
  extraWidth?: string;
  status: string;
  /** 예정된 몫을 설명하는 짧은 글 */
  extra?: string;
  tone: Tone;
}) {
  return (
    <li className="bg-surface flex min-w-0 flex-col gap-1.5 rounded-[14px] p-3">
      <span className="text-muted text-[12.5px] font-semibold">{label}</span>
      <span className="text-[19px] font-extrabold tracking-[-0.02em] tabular-nums">
        {value}
        <span className="text-hint text-xs font-semibold">{suffix}</span>
      </span>
      <Track className="bg-track flex h-[5px] overflow-hidden rounded-full">
        <Fill
          size={width}
          className={cn("h-full", tone === "success" ? "bg-success" : "bg-primary")}
        />
        {extraWidth && <Fill size={extraWidth} delay={0.15} className="bg-primary-light h-full" />}
      </Track>
      <span className="flex flex-wrap gap-x-1.5 text-[12.5px] font-bold">
        <span className={TONE[tone]}>{status}</span>
        {extra && <span className="text-primary-strong">{extra}</span>}
      </span>
    </li>
  );
}

/**
 * 교과 학점을 채우는 묶음 한 줄: 이수한 만큼 진하게, 이번 학기 수강분은 연하게.
 * 아직 기준에 못 미치는 숫자는 빨갛게, 채운 것은 회색으로 보여준다. 오른쪽의 합계도, 아래의 세부 요건도 그렇다.
 * 채웠는지는 ✓와 같은 기준이다 (이번 학기 수강분을 들은 것으로 친다).
 * (시안은 계획으로도 못 채울 때만 합계를 빨갛게 하지만, 부족하면 바로 보이게 따로 정했다.)
 */
function Breakdown({ row }: { row: BreakdownRow }) {
  const name = row.kind === "track" ? shortUnitName(row.name) : row.name;
  const total = row.earned + row.in_progress;
  const short = total < row.required;
  return (
    <li className="flex flex-col gap-1.5">
      <div className="flex justify-between gap-3 text-sm">
        <span className="font-semibold">{name}</span>
        <span className={cn("font-bold tabular-nums", short ? "text-danger" : "text-muted")}>
          {credits(total)} / {credits(row.required)}
        </span>
      </div>
      <Track
        label={`${name} ${credits(row.required)}학점 중 ${credits(total)}학점`}
        className="bg-track flex h-[7px] overflow-hidden rounded-full"
      >
        <Fill size={ratio(row.earned, row.required)} className="bg-primary" />
        <Fill
          size={ratio(Math.min(row.in_progress, row.required - row.earned), row.required)}
          delay={0.15}
          className="bg-primary-light"
        />
      </Track>
      <span className="text-hint text-[12.5px] leading-[1.45]">
        {row.kind === "free"
          ? "전공·교양 구분 없이 채워요"
          : row.parts.map((part, i) => (
              <Fragment key={part.label}>
                {i > 0 && " · "}
                {/* 아직 못 채운 세부 요건은 빨갛게, 채운 것은 회색 ✓로 구분한다 */}
                <span className={part.met ? undefined : "text-danger font-bold"}>
                  {part.label} {credits(part.earned)}/{credits(part.required)}
                  {part.met && " ✓"}
                </span>
              </Fragment>
            ))}
      </span>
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
  // 담아 둔 프로그램의 포인트는 남은 만큼까지만 막대에 잇는다
  const pointsSaved = Math.min(points.saved, pointsLeft);
  const [certOpen, setCertOpen] = useState(false);
  return (
    <HomeCard title="졸업요건">
      <ul className="grid grid-cols-3 gap-2">
        <Tile
          label="교과"
          value={
            <CountUp
              value={total.earned}
              decimals={Number.isInteger(total.earned) ? 0 : 1}
              format={credits}
            />
          }
          suffix={`/${total.required}`}
          width={ratio(total.earned, total.required)}
          status={left > 0 ? `${credits(left)}학점 남음` : "충족 ✓"}
          tone={left > 0 ? "muted" : "success"}
        />
        <Tile
          label="비교과"
          value={<CountUp value={points.earned} />}
          suffix={`/${points.required}P`}
          width={ratio(points.earned, points.required)}
          extraWidth={pointsSaved > 0 ? ratio(pointsSaved, points.required) : undefined}
          status={pointsLeft > 0 ? `${pointsLeft}P 남음` : "충족 ✓"}
          extra={pointsSaved > 0 ? `담은 것 +${points.saved}P` : undefined}
          tone={pointsLeft > 0 ? "muted" : "success"}
        />
        {gpa.value === null ? (
          <Tile
            label="평점"
            value="-"
            suffix={`/${GPA_MAX}`}
            width="0%"
            status="성적 없음"
            tone="muted"
          />
        ) : (
          <Tile
            label="평점"
            value={<CountUp value={gpa.value} decimals={2} format={(n) => n.toFixed(2)} />}
            suffix={`/${GPA_MAX}`}
            width={ratio(gpa.value, GPA_MAX)}
            status={gpa.met ? "충족 ✓" : `${gpa.required.toFixed(1)} 미만`}
            tone={gpa.met ? "success" : "danger"}
          />
        )}
      </ul>
      {certs && (
        <button
          type="button"
          onClick={() => setCertOpen(true)}
          aria-haspopup="dialog"
          className="border-surface-2 flex min-h-12 items-center gap-2 rounded-xl border px-3.5 text-left transition-opacity duration-150 active:opacity-60"
        >
          <span className="text-sm font-bold">트랙 졸업 인증</span>
          <span
            className={cn(
              "min-w-0 truncate text-[13px]",
              certs.missing.length === 0 ? "text-success font-bold" : "text-muted",
            )}
          >
            {certs.missing.length === 0
              ? "통과 ✓"
              : certs.submit_term.current
                ? "이번 학기에 제출해요"
                : `${certs.submit_term.year}학년 ${certs.submit_term.term}학기에 제출해요`}
          </span>
          <span aria-hidden="true" className="text-muted ml-auto flex-none text-base">
            ›
          </span>
        </button>
      )}
      <AnimatePresence>
        {certs && certOpen && (
          <CertificationModal certs={certs} onClose={() => setCertOpen(false)} />
        )}
      </AnimatePresence>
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
              <span className="bg-primary size-2 rounded-xs" />
              이수
            </span>
            <span className="flex items-center gap-1">
              <span className="bg-primary-light size-2 rounded-xs" />
              이번 학기
            </span>
          </div>
        </>
      )}
    </HomeCard>
  );
}
