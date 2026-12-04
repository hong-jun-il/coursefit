"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { useState } from "react";
import { SubHeader } from "@/components/layout/SubHeader";
import { FilterChips } from "@/components/ui";
import { usePrograms } from "@/hooks/usePrograms";
import { useRequireStudent } from "@/hooks/useRequireStudent";
import { errorMessage } from "@/lib/api";
import type { Program, ProgramFilter, ProgramPoints } from "@/types/home";
import { startLabel } from "@/utils/date";
import { DeadlineBadge } from "./components/DeadlineBadge";
import { SaveButton } from "./components/SaveButton";

const FILTERS: { id: ProgramFilter; label: string }[] = [
  { id: "open", label: "신청 가능" },
  { id: "closing", label: "마감 임박" },
  { id: "saved", label: "담은 것" },
];

const EMPTY: Record<ProgramFilter, string> = {
  open: "지금 신청할 수 있는 프로그램이 없어요.",
  closing: "마감이 가까운 프로그램이 없어요.",
  saved: "아직 담은 프로그램이 없어요.",
};

function ProgramRow({ program }: { program: Program }) {
  const when = startLabel(program.run_start, program.run_end);
  return (
    <li className="border-surface-2 flex items-center gap-3 border-t py-3.5">
      <div className="flex min-w-0 flex-1 flex-col gap-[5px]">
        <div className="flex items-center gap-1.5">
          <DeadlineBadge dDay={program.d_day} open={program.open} />
          {program.points !== null && (
            <span className="text-primary text-[13px] font-extrabold">+{program.points}P</span>
          )}
        </div>
        <Link href={`/home/programs/${program.id}`} className="text-[15px] leading-[1.4] font-bold">
          {program.title}
        </Link>
        <span className="text-muted text-[12.5px]">
          {[program.institution, when].filter(Boolean).join(" · ")}
        </span>
      </div>
      <SaveButton program={program} label="담기" className="w-16" />
    </li>
  );
}

/** 비교과 포인트: 이수한 만큼 진하게, 담아 둔 프로그램을 마치면 받을 만큼은 연하게. */
function PointsCard({ points }: { points: ProgramPoints }) {
  const saved = Math.min(points.saved, points.short);
  const width = (value: number) => `${Math.min(100, (value / points.required) * 100)}%`;
  return (
    <section className="bg-surface mx-5 mt-1.5 flex flex-col gap-2 rounded-2xl px-4 py-3.5">
      <div className="flex items-baseline justify-between">
        <h2 className="text-muted text-sm font-semibold">비교과 포인트</h2>
        <span className="text-[15px] font-extrabold tabular-nums">
          {points.earned} / {points.required}P
        </span>
      </div>
      <div
        role="img"
        aria-label={`${points.required}포인트 중 이수 ${points.earned}, 담은 것 ${points.saved}`}
        className="bg-track flex h-[7px] overflow-hidden rounded-full"
      >
        <motion.div
          className="bg-primary h-full"
          initial={{ width: 0 }}
          animate={{ width: width(points.earned) }}
          transition={{ duration: 0.5, ease: "easeOut" }}
        />
        <motion.div
          className="bg-primary-light h-full"
          initial={{ width: 0 }}
          animate={{ width: width(saved) }}
          transition={{ duration: 0.5, ease: "easeOut" }}
        />
      </div>
      {points.saved > 0 && (
        <div className="text-muted flex gap-3 text-xs">
          <span className="flex items-center gap-1">
            <span className="bg-primary size-2 rounded-sm" />
            이수 {points.earned}
          </span>
          <span className="flex items-center gap-1">
            <span className="bg-primary-light size-2 rounded-sm" />
            담은 것 +{points.saved}
          </span>
        </div>
      )}
      <p className="text-muted text-[13px]">
        {points.short === 0
          ? "모두 채웠어요."
          : points.saved > 0
            ? `담은 ${points.saved_count}개를 마치면 ${points.short - saved}P 남아요.`
            : `${points.short}P 남았어요.`}
      </p>
    </section>
  );
}

/** 6f 비교과 전체: 신청할 수 있는 프로그램을 마감이 빠른 순으로 보고 담는다. */
export function ProgramsScreen() {
  const studentId = useRequireStudent();
  const [filter, setFilter] = useState<ProgramFilter>("open");
  const { data, error } = usePrograms(filter, Boolean(studentId));
  const points = data?.points;

  return (
    <div className="flex flex-1 flex-col">
      <SubHeader title="비교과 프로그램" backHref="/home" />
      {points && <PointsCard points={points} />}
      <FilterChips
        label="프로그램 보기"
        options={FILTERS}
        value={filter}
        onChange={setFilter}
        className="px-5 pt-3.5"
      />
      {error && !data ? (
        <p role="alert" className="text-muted px-5 py-6 text-sm">
          {errorMessage(error)}
        </p>
      ) : !data ? (
        <p className="text-muted px-5 py-6 text-sm">불러오는 중이에요.</p>
      ) : (
        <>
          <div className="text-muted flex justify-between px-5 pt-2.5 text-[13px]">
            <span>{data.items.length}개</span>
            <span className="text-ink font-bold">마감 빠른 순</span>
          </div>
          {data.items.length === 0 ? (
            <p className="text-muted px-5 py-6 text-sm">{EMPTY[filter]}</p>
          ) : (
            <ul className="flex flex-col px-5 pt-1 pb-6">
              {data.items.map((program) => (
                <ProgramRow key={program.id} program={program} />
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
