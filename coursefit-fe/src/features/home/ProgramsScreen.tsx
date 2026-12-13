"use client";

import Link from "next/link";
import { useState } from "react";
import { SubHeader } from "@/components/layout/SubHeader";
import { Chevron, CountUp, Fill, FilterChips, Intro, Rise, Track } from "@/components/ui";
import { usePrograms } from "@/hooks/usePrograms";
import { useRequireStudent } from "@/hooks/useRequireStudent";
import { errorMessage } from "@/lib/api";
import type { Program, ProgramFilter, ProgramPoints } from "@/types/home";
import { cn } from "@/utils/cn";
import { startLabel } from "@/utils/date";
import { DeadlineBadge } from "./components/DeadlineBadge";
import { SaveButton } from "./components/SaveButton";

const FILTERS: { id: ProgramFilter; label: string }[] = [
  { id: "open", label: "신청 가능" },
  { id: "closing", label: "마감 임박" },
  { id: "saved", label: "담은 것" },
];

type Sort = "deadline" | "points";

const SORTS: { id: Sort; label: string }[] = [
  { id: "deadline", label: "마감 빠른 순" },
  { id: "points", label: "포인트 높은 순" },
];

/** 서버는 마감이 빠른 순으로 준다. 포인트 순은 포인트가 같으면 그 순서를 지키고, 포인트가 없으면 맨 뒤로 보낸다. */
function sorted(items: Program[], sort: Sort): Program[] {
  if (sort === "deadline") return items;
  return [...items].sort((a, b) => (b.points ?? -1) - (a.points ?? -1));
}

const EMPTY: Record<ProgramFilter, string> = {
  open: "지금 신청할 수 있는 프로그램이 없어요.",
  closing: "마감이 가까운 프로그램이 없어요.",
  saved: "아직 담은 프로그램이 없어요.",
};

function ProgramRow({ program }: { program: Program }) {
  const when = startLabel(program.run_start, program.run_end);
  return (
    <li className="border-surface-2 relative flex items-center gap-3 border-t py-3.5 transition-opacity duration-150 has-[a:active]:opacity-60">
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
    <section className="bg-surface mx-5 mt-1.5 flex flex-col gap-2 rounded-2xl px-4 py-3.5">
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
            : `${points.short}P 남았어요.`}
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
      className="flex animate-pulse flex-col px-5 pt-9 motion-reduce:animate-none"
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

/** 6f 비교과 전체: 신청할 수 있는 프로그램을 마감이 빠른 순이나 포인트 높은 순으로 보고 담는다. */
export function ProgramsScreen() {
  const studentId = useRequireStudent();
  const [filter, setFilter] = useState<ProgramFilter>("open");
  const [sort, setSort] = useState<Sort>("deadline");
  const { data, error } = usePrograms(filter, Boolean(studentId));
  const points = data?.points;
  // 데이터를 기다렸다가 그릴 때만 등장 효과를 튼다
  const [intro] = useState(!data);

  return (
    <div className="flex flex-1 flex-col">
      <SubHeader title="비교과 프로그램" backHref="/home" />
      <Intro play={intro} className="flex flex-1 flex-col">
        {points && (
          <Rise>
            <PointsCard points={points} />
          </Rise>
        )}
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
          <ListSkeleton />
        ) : (
          <Rise>
            <div className="text-muted flex items-center justify-between px-5 pt-2.5 text-[13px]">
              <span>{data.items.length}개</span>
              <SortMenu value={sort} onChange={setSort} />
            </div>
            {data.items.length === 0 ? (
              <p className="text-muted px-5 py-6 text-sm">{EMPTY[filter]}</p>
            ) : (
              <ul className="flex flex-col px-5 pt-1 pb-6">
                {sorted(data.items, sort).map((program) => (
                  <ProgramRow key={program.id} program={program} />
                ))}
              </ul>
            )}
          </Rise>
        )}
      </Intro>
    </div>
  );
}

/** "마감 빠른 순 ⌄". 누르면 바로 아래에 정렬을 고르는 작은 메뉴가 뜬다. */
function SortMenu({ value, onChange }: { value: Sort; onChange: (sort: Sort) => void }) {
  const [open, setOpen] = useState(false);
  const current = SORTS.find((s) => s.id === value) ?? SORTS[0];
  return (
    <div
      className="relative -my-3"
      onKeyDown={(event) => {
        if (open && event.key === "Escape") setOpen(false);
      }}
    >
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`정렬: ${current.label}`}
        onClick={() => setOpen((prev) => !prev)}
        className="text-ink flex min-h-10 items-center gap-1 font-bold"
      >
        {current.label}
        <Chevron />
      </button>
      {open && (
        <>
          {/* 바깥을 누르면 닫힌다 */}
          <button
            type="button"
            tabIndex={-1}
            aria-hidden="true"
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-10 cursor-default"
          />
          <div
            role="menu"
            aria-label="정렬"
            className="absolute top-full right-0 z-20 mt-1 flex w-[168px] flex-col rounded-[14px] bg-white py-1 shadow-[0_0_0_1px_rgba(3,46,110,0.06),0_12px_32px_rgba(3,46,110,0.22)]"
          >
            {SORTS.map((s) => (
              <button
                key={s.id}
                type="button"
                role="menuitemradio"
                aria-checked={s.id === value}
                onClick={() => {
                  setOpen(false);
                  onChange(s.id);
                }}
                className={cn(
                  "border-surface-2 flex min-h-[46px] items-center justify-between border-t px-3.5 text-left text-[15px] font-semibold transition-opacity duration-150 first:border-t-0 active:opacity-60",
                  s.id === value ? "text-primary-strong" : "text-ink",
                )}
              >
                {s.label}
                {s.id === value && <span aria-hidden="true">✓</span>}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
