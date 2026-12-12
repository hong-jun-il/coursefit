"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { BottomBar } from "@/components/layout/BottomBar";
import { SubHeader } from "@/components/layout/SubHeader";
import type { Line, TrackCheck } from "@/types/onboarding";
import type { SimulateResult } from "@/types/roadmap";
import { cn } from "@/utils/cn";
import { credits } from "@/utils/format";
import { shortUnitName, withRo } from "@/utils/korean";
import { CATEGORY_LABEL, CategoryChip } from "./CategoryChip";
import { Pending } from "./Pending";

const GRID = "grid grid-cols-[minmax(0,1fr)_62px_76px_70px] items-center gap-x-2 whitespace-nowrap";
const got = (line: Line) => line.earned + line.in_progress;

type Taken = { taken_year: number; taken_term: number; credits: number };

/** 수강한 학기별로 묶는다. */
function byTerm<T extends Taken>(rows: T[]): { label: string; rows: T[] }[] {
  const groups = new Map<string, T[]>();
  [...rows]
    .sort((a, b) => a.taken_year - b.taken_year || a.taken_term - b.taken_term)
    .forEach((row) => {
      const label = `${row.taken_year}년 ${row.taken_term}학기`;
      groups.set(label, [...(groups.get(label) ?? []), row]);
    });
  return [...groups].map(([label, items]) => ({ label, rows: items }));
}

const total = (rows: Taken[]) => credits(rows.reduce((sum, r) => sum + r.credits, 0));

function Row({
  label,
  now,
  after,
  short,
}: {
  label: string;
  now: string;
  after: string;
  /** 바꾼 뒤 모자라는 학점. 0이면 충분 */
  short: number;
}) {
  return (
    <div className={cn(GRID, "border-line min-h-[54px] border-t")}>
      <span className="text-[15.5px] font-bold">{label}</span>
      <span className="text-muted text-right text-[15px] tabular-nums">{now}</span>
      <span
        className={cn(
          "text-right text-[17px] font-extrabold tabular-nums",
          short > 0 && "text-danger",
        )}
      >
        {after}
      </span>
      <span
        className={cn(
          "justify-self-end rounded-[7px] px-2 py-1 text-[12.5px] font-bold",
          short > 0 ? "bg-danger-soft text-danger" : "bg-success-soft text-success-deep",
        )}
      >
        {short > 0 ? `${credits(short)} 부족` : "충분"}
      </span>
    </div>
  );
}

function TermGroup({
  label,
  count,
  sum,
  children,
}: {
  label: string;
  count: number;
  sum: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between">
        <h3 className="text-muted text-[13.5px] font-bold">{label}</h3>
        <span className="text-muted text-[12.5px]">
          {count}과목 · {sum}학점
        </span>
      </div>
      <ul className="border-line flex flex-col rounded-2xl border px-4">{children}</ul>
    </div>
  );
}

/** 3d-3 바꿔보기 결과: 얼마를 새로 들어야 하는지와, 구분이 바뀌는 과목. */
export function TrackChangeResult({
  result,
  onBack,
}: {
  result: SimulateResult;
  onBack: () => void;
}) {
  const router = useRouter();
  const [showKept, setShowKept] = useState(false);
  const slot = result.changed_slots[0] ?? 1;
  const find = (tracks: TrackCheck[], s: number) => tracks.find((t) => t.slot === s);
  const before = find(result.before.tracks, slot);
  const after = find(result.after.tracks, slot);
  const otherSlot = slot === 1 ? 2 : 1;
  const otherBefore = find(result.before.tracks, otherSlot);
  const otherAfter = find(result.after.tracks, otherSlot);
  if (!after) return null;

  const electiveNeed =
    (after.subtotal.required ?? 0) - (after.basic.required ?? 0) - (after.required.required ?? 0);
  const rest = Math.max(0, after.need - after.basic.short - after.required.short);
  const parts = [
    after.basic.short > 0 && `전공기초 ${credits(after.basic.short)}학점`,
    after.required.short > 0 && `전공필수 ${credits(after.required.short)}학점`,
    rest > 0 && `전공 학점 ${credits(rest)}학점`,
  ].filter(Boolean);
  const pair = (line: Line) => `${credits(got(line))} / ${line.required ?? "-"}`;
  const otherSame =
    otherBefore && otherAfter && got(otherBefore.subtotal) === got(otherAfter.subtotal);

  return (
    <div className="flex flex-1 flex-col">
      <SubHeader title="바꿔보기 결과" onBack={onBack} />
      <div className="flex flex-col gap-2 px-6 pt-5">
        <p className="text-muted text-[13.5px] font-semibold">
          {slot}트랙 {before ? shortUnitName(before.name) : "없음"} → {shortUnitName(after.name)}
        </p>
        <h2 className="text-[26px] leading-[1.35] font-extrabold tracking-[-0.03em]">
          {after.need > 0 ? (
            <>
              <span className="text-danger">{credits(after.need)}학점</span>을
              <br />
              새로 들어야 해요
            </>
          ) : (
            <>
              새로 들어야 할
              <br />
              학점이 없어요
            </>
          )}
        </h2>
        {parts.length > 0 && (
          <p className="text-muted text-[14.5px] leading-normal">{parts.join(", ")}이에요.</p>
        )}
      </div>
      <section className="bg-surface mx-4 mt-5 flex flex-col rounded-[18px] px-[18px] pt-1.5 pb-1">
        <div className={cn(GRID, "min-h-9")}>
          <span className="text-muted text-[12.5px] font-bold">{slot}트랙 요건</span>
          <span className="text-muted text-right text-[12.5px] font-bold">지금</span>
          <span className="text-muted text-right text-[12.5px] font-bold">바꾸면</span>
          <span />
        </div>
        <Row
          label="전공기초"
          now={before ? pair(before.basic) : "-"}
          after={pair(after.basic)}
          short={after.basic.short}
        />
        <Row
          label="전공필수"
          now={before ? pair(before.required) : "-"}
          after={pair(after.required)}
          short={after.required.short}
        />
        <Row
          label="전공선택"
          now={before ? credits(got(before.elective)) : "-"}
          after={credits(got(after.elective))}
          short={Math.max(0, electiveNeed - got(after.elective))}
        />
        <Row
          label="소계"
          now={before ? pair(before.subtotal) : "-"}
          after={pair(after.subtotal)}
          short={after.subtotal.short}
        />
      </section>
      {otherSame && otherAfter && (
        <p className="text-muted px-6 pt-2.5 text-[12.5px] leading-normal">
          {otherSlot}트랙 {shortUnitName(otherAfter.name)}의 소계는 {pair(otherAfter.subtotal)}{" "}
          그대로예요.
        </p>
      )}
      <div className="flex items-baseline justify-between px-6 pt-7">
        <h2 className="text-[17px] font-bold">구분이 바뀌는 과목</h2>
        <span className="text-muted text-[13.5px] font-semibold">
          {result.changes.length}과목 · {total(result.changes)}학점
        </span>
      </div>
      {result.changes.length === 0 ? (
        <p className="text-muted px-6 pt-3 text-sm">구분이 바뀌는 과목이 없어요.</p>
      ) : (
        <div className="mx-4 mt-3.5 flex flex-col gap-4">
          {byTerm(result.changes).map((group) => (
            <TermGroup
              key={group.label}
              label={group.label}
              count={group.rows.length}
              sum={total(group.rows)}
            >
              {group.rows.map((course) => (
                <li
                  key={`${course.code}-${course.name}`}
                  className="border-surface-2 flex flex-col gap-1.5 border-t py-3 first:border-t-0"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="min-w-0 flex-1 text-[15.5px] font-bold">{course.name}</span>
                    <span className="flex items-center gap-1.5 whitespace-nowrap">
                      <CategoryChip category={course.from} />
                      <span className="text-muted text-[13px]" aria-label="에서">
                        →
                      </span>
                      <CategoryChip category={course.to} />
                    </span>
                  </div>
                  {course.movable_to && course.movable_category && (
                    <p className="text-primary-strong text-[12.5px] leading-[1.45]">
                      {course.movable_to}트랙으로 옮기면{" "}
                      {withRo(CATEGORY_LABEL[course.movable_category] ?? course.movable_category)}{" "}
                      인정돼요
                    </p>
                  )}
                </li>
              ))}
            </TermGroup>
          ))}
        </div>
      )}
      {result.unchanged.length > 0 && (
        <>
          <button
            type="button"
            aria-expanded={showKept}
            onClick={() => setShowKept((v) => !v)}
            className="bg-surface mx-4 mt-2 flex min-h-[52px] items-center gap-2.5 rounded-2xl px-4 text-left"
          >
            <span className="flex-1 text-sm font-semibold">
              그대로인 과목 · {result.unchanged.length}과목 {total(result.unchanged)}학점
            </span>
            <span className="text-primary-strong text-[13px] font-bold">
              {showKept ? "접기 ⌃" : "보기 ›"}
            </span>
          </button>
          {showKept && (
            <div className="mx-4 mt-3.5 flex flex-col gap-4">
              {byTerm(result.unchanged).map((group) => (
                <TermGroup
                  key={group.label}
                  label={group.label}
                  count={group.rows.length}
                  sum={total(group.rows)}
                >
                  {group.rows.map((course) => (
                    <li
                      key={`${course.code}-${course.name}`}
                      className="border-surface-2 flex min-h-[50px] items-center gap-2.5 border-t first:border-t-0"
                    >
                      <span className="min-w-0 flex-1 text-[15.5px] font-bold">{course.name}</span>
                      <span className="flex items-center gap-1.5 whitespace-nowrap">
                        <CategoryChip category={course.category} />
                        <span className="text-muted text-[13px]">그대로</span>
                      </span>
                    </li>
                  ))}
                </TermGroup>
              ))}
            </div>
          )}
        </>
      )}
      <BottomBar>
        <button
          type="button"
          onClick={() => router.push("/roadmap")}
          className="bg-surface h-14 w-24 flex-none rounded-2xl text-[15px] font-bold"
        >
          닫기
        </button>
        <div className="min-w-0 flex-1">
          <Pending className="bg-primary flex h-14 w-full items-center justify-center rounded-2xl text-[15.5px] font-bold text-white">
            비교용 로드맵으로 저장
          </Pending>
        </div>
      </BottomBar>
    </div>
  );
}
