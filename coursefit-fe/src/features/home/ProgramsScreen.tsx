"use client";

import Link from "next/link";
import { useState } from "react";
import { SubHeader } from "@/components/layout/SubHeader";
import { CountUp, Fill, FilterChips, Intro, Rise, Track } from "@/components/ui";
import { BackIcon } from "@/components/ui/icons";
import { LoadError } from "@/components/ui/LoadError";
import { usePrograms } from "@/hooks/usePrograms";
import { useRequireStudent } from "@/hooks/useRequireStudent";
import type { Program, ProgramFilter, ProgramPoints } from "@/types/home";
import { startLabel } from "@/utils/date";
import { DeadlineBadge } from "./components/DeadlineBadge";
import { SaveButton } from "./components/SaveButton";

const FILTERS: { id: ProgramFilter; label: string }[] = [
  { id: "open", label: "신청 가능" },
  { id: "closing", label: "마감 임박" },
  { id: "saved", label: "담은 프로그램" },
];

const EMPTY: Record<ProgramFilter, string> = {
  open: "지금 신청할 수 있는 프로그램이 없어요.",
  closing: "마감이 가까운 프로그램이 없어요.",
  saved: "아직 담은 프로그램이 없어요.",
};

function ProgramRow({ program }: { program: Program }) {
  const when = startLabel(program.run_start, program.run_end);
  return (
    <li className="border-surface-2 lg:hover:bg-surface/70 relative flex items-center gap-3 border-t py-3.5 transition-[opacity,background-color] duration-200 has-[a:active]:opacity-60 lg:-mx-2.5 lg:rounded-xl lg:px-2.5">
      <div className="flex min-w-0 flex-1 flex-col gap-[5px]">
        <div className="flex items-center gap-1.5">
          <DeadlineBadge dDay={program.d_day} open={program.open} />
          {program.points !== null && (
            <span className="text-primary text-[13px] font-extrabold">+{program.points}P</span>
          )}
        </div>
        {/* after로 링크를 줄 전체에 펼친다 */}
        <Link
          href={`/home/programs/${program.id}`}
          className="text-[15px] leading-[1.4] font-bold after:absolute after:inset-0"
        >
          {program.title}
        </Link>
        <span className="text-muted text-[12.5px]">
          {[program.institution, when].filter(Boolean).join(" · ")}
        </span>
      </div>
      <SaveButton program={program} label="담기" className="relative w-16" />
    </li>
  );
}

/** 비교과 포인트: 이수한 만큼 진하게, 담아 둔 프로그램을 마치면 받을 만큼은 연하게. */
function PointsCard({ points }: { points: ProgramPoints }) {
  const saved = Math.min(points.saved, points.short);
  const width = (value: number) => `${Math.min(100, (value / points.required) * 100)}%`;
  return (
    <section className="bg-surface mx-5 mt-1.5 flex flex-col gap-2 rounded-2xl px-4 py-3.5 lg:m-0 lg:gap-2.5 lg:rounded-[20px] lg:bg-white lg:p-5">
      <div className="flex items-baseline justify-between">
        <h2 className="text-muted text-sm font-semibold">비교과 포인트</h2>
        <span className="text-[15px] font-extrabold tabular-nums">
          <CountUp value={points.earned} /> / {points.required}P
        </span>
      </div>
      <Track
        label={`${points.required}포인트 중 이수 ${points.earned}, 담은 것 ${points.saved}`}
        className="bg-track flex h-[7px] overflow-hidden rounded-full"
      >
        <Fill size={width(points.earned)} className="bg-primary h-full" />
        <Fill size={width(saved)} delay={0.15} className="bg-primary-light h-full" />
      </Track>
      {points.saved > 0 && (
        <div className="text-muted flex gap-3 text-xs">
          <span className="flex items-center gap-1">
            <span className="bg-primary size-2 rounded-xs" />
            이수 {points.earned}
          </span>
          <span className="flex items-center gap-1">
            <span className="bg-primary-light size-2 rounded-xs" />
            담은 것 +{points.saved}
          </span>
        </div>
      )}
      <p className="text-muted text-[13px]">
        {points.short === 0
          ? "모두 채웠어요."
          : points.saved > 0
            ? `담은 ${points.saved_count}개를 마치면 ${points.short - saved}P 남아요.`
            : `졸업까지 ${points.short}P 더 필요해요.`}
      </p>
    </section>
  );
}

const SKELETON_ROWS = ["a", "b", "c", "d", "e"];

/** 목록을 불러오는 동안 줄의 자리를 잡아 둔다. */
function ListSkeleton() {
  return (
    <div
      role="status"
      aria-label="불러오는 중이에요"
      className="flex animate-pulse flex-col px-5 pt-9 motion-reduce:animate-none lg:rounded-[20px] lg:bg-white lg:px-6 lg:pt-4"
    >
      {SKELETON_ROWS.map((key) => (
        <div key={key} className="border-surface-2 flex items-center gap-3 border-t py-3.5">
          <div className="flex flex-1 flex-col gap-2">
            <div className="bg-surface-2 h-5 w-24 rounded-md" />
            <div className="bg-surface-2 h-5 w-4/5 rounded-md" />
            <div className="bg-surface-2 h-4 w-40 rounded-md" />
          </div>
          <div className="bg-surface-2 h-11 w-16 rounded-xl" />
        </div>
      ))}
    </div>
  );
}

/** 6f 비교과 전체: 신청할 수 있는 프로그램을 마감이 빠른 순으로 보고 담는다. */
export function ProgramsScreen() {
  const studentId = useRequireStudent();
  const [filter, setFilter] = useState<ProgramFilter>("open");
  const { data, error } = usePrograms(filter, Boolean(studentId));
  const points = data?.points;
  // 데이터를 기다렸다가 그릴 때만 등장 효과를 튼다
  const [intro] = useState(!data);

  return (
    // 데스크톱에서는 본문 전체를 쓴다: 왼쪽에 프로그램 목록, 오른쪽에 따라 내려오는 비교과 포인트
    <div data-wide className="flex flex-1 flex-col lg:gap-[18px] lg:px-7 lg:pt-6 lg:pb-7">
      <div className="contents lg:hidden">
        <SubHeader title="비교과 프로그램" backHref="/home" />
      </div>
      <Link
        href="/home"
        className="-mb-1 hidden items-center gap-1.5 self-start text-sm font-bold transition-opacity duration-150 hover:opacity-70 lg:flex"
      >
        <BackIcon size={18} />홈
      </Link>
      <h1 className="hidden text-[26px] font-extrabold tracking-[-0.03em] lg:block">
        비교과 프로그램
      </h1>
      <Intro
        play={intro}
        className="flex flex-1 flex-col lg:grid lg:flex-none lg:grid-cols-[minmax(0,1fr)_328px] lg:items-start lg:gap-4"
      >
        {points && (
          <Rise className="lg:sticky lg:top-6 lg:order-2">
            <PointsCard points={points} />
          </Rise>
        )}
        <div className="contents lg:order-1 lg:flex lg:min-w-0 lg:flex-col lg:gap-3.5">
          <FilterChips
            label="프로그램 보기"
            options={FILTERS}
            value={filter}
            onChange={setFilter}
            className="px-5 pt-3.5 lg:gap-2 lg:p-0 lg:[&>button]:h-[38px] lg:[&>button]:px-3.5 lg:[&>button]:text-sm lg:[&>button[aria-pressed=false]]:bg-white"
          />
          {error && !data ? (
            <div className="px-5 py-6 lg:rounded-[20px] lg:bg-white">
              <LoadError error={error} />
            </div>
          ) : !data ? (
            <ListSkeleton />
          ) : (
            <Rise className="lg:rounded-[20px] lg:bg-white lg:px-6 lg:pt-4 lg:pb-2">
              <div className="text-muted flex items-center justify-between px-5 pt-2.5 text-[13px] lg:px-0 lg:pt-0">
                <span>{data.items.length}개</span>
                <span>마감 임박순</span>
              </div>
              {data.items.length === 0 ? (
                <p className="text-muted px-5 py-6 text-sm lg:px-0">{EMPTY[filter]}</p>
              ) : (
                <ul className="flex flex-col px-5 pt-1 pb-6 lg:px-0 lg:pt-2.5 lg:pb-0">
                  {data.items.map((program) => (
                    <ProgramRow key={program.id} program={program} />
                  ))}
                </ul>
              )}
            </Rise>
          )}
        </div>
      </Intro>
    </div>
  );
}
