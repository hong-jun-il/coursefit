"use client";

import { useEffect, useRef } from "react";
import type { MainRoadmap, RoadmapItem, RoadmapTerm } from "@/types/roadmap";
import { cn } from "@/utils/cn";
import { credits } from "@/utils/format";
import { termName } from "./parts";

/** 과목 줄 오른쪽의 꼬리표. 전공은 구분(전기·전필·전선), 그 밖은 종류를 적는다 (시안 8b) */
const PILL: Record<string, string> = {
  전필: "bg-danger-soft text-danger",
  전기: "bg-success-soft text-success-deep",
  전선: "bg-grad-soft text-grad",
  비교과: "bg-progress-soft text-progress-deep",
  자격증: "bg-success-soft text-success-deep",
  교외: "bg-surface-2 text-lane-outside",
};
const PILL_BASE = "bg-primary-soft text-primary-strong";

export function pillOf(item: RoadmapItem): { text: string; className: string } {
  const text =
    item.major ??
    (item.lane === "학점인정"
      ? "학점인정"
      : item.credits !== null
        ? item.tag
        : item.tag === "비교과" || item.tag === "자격증"
          ? item.tag
          : "교외");
  return { text, className: PILL[text] ?? PILL_BASE };
}

/** 학기 이름 오른쪽의 한 줄: 지난 학기는 학점과 평점, 이번 학기는 학점, 남은 학기는 담은 학점. */
export function meta(term: RoadmapTerm): string {
  const total = `${credits(term.credits)}학점`;
  if (term.state === "done") return term.gpa !== null ? `${total} · ${term.gpa.toFixed(2)}` : total;
  if (term.state === "current") return total;
  return term.credits === 0 ? "" : `${total} 담음`;
}

const row =
  "bg-surface flex min-h-[34px] w-full items-center gap-1.5 rounded-[9px] py-1.5 pr-[9px] pl-2.5 text-left";

function TermSection({
  term,
  fresh,
  onAdd,
  onDetail,
  onRetry,
  onDelete,
}: {
  term: RoadmapTerm;
  fresh: boolean;
  onAdd: () => void;
  onDetail: () => void;
  onRetry: (item: RoadmapItem) => void;
  onDelete: () => void;
}) {
  const name = termName(term);
  const past = term.state === "done";
  return (
    <section
      aria-label={name}
      data-fresh={fresh ? "" : undefined}
      className={cn(
        "flex flex-col gap-[5px] rounded-[14px] px-1.5 py-2 transition-colors duration-200",
        term.state === "current" && "bg-term-now",
        // 방금 추가한 학기는 파란 테두리로 알아보게 한다
        fresh && "outline-primary outline-[1.5px]",
      )}
    >
      <button
        type="button"
        onClick={onDetail}
        aria-label={`${name} 상세`}
        aria-haspopup="dialog"
        className="hover:bg-ink/[0.04] flex min-h-7 items-center gap-1.5 rounded-lg px-1 text-left transition-colors duration-200"
      >
        <span className="text-sm font-bold">{term.term}학기</span>
        {term.state === "current" && (
          <span className="bg-progress-soft text-progress-deep rounded-md px-1.5 py-0.5 text-[11px] font-bold">
            수강 중
          </span>
        )}
        <span className="text-muted ml-auto text-xs tabular-nums">{meta(term)}</span>
      </button>
      {term.items.map((item, i) => {
        const pill = pillOf(item);
        const key = `${item.kind}-${item.name}-${i}`;
        if (item.missed) {
          return (
            <div
              key={key}
              className="border-line-dash flex min-h-[34px] items-center gap-1.5 rounded-[9px] border border-dashed py-1 pr-1 pl-2.5"
            >
              <span className="text-muted min-w-0 flex-1 text-[13px] leading-[1.3] font-semibold">
                {item.name}
              </span>
              {item.retry ? (
                <button
                  type="button"
                  aria-label={`${item.name} 다시 담기`}
                  aria-haspopup="dialog"
                  onClick={() => onRetry(item)}
                  className="press bg-primary-soft text-primary-strong flex h-[26px] flex-none items-center rounded-[7px] px-2 text-[11.5px] font-bold"
                >
                  다시 담기
                </button>
              ) : (
                <span className="text-danger flex-none pr-1.5 text-[11px] font-bold">
                  {item.again ? `${termName(item.again)}에 담음` : "못 들음"}
                </span>
              )}
            </div>
          );
        }
        return (
          <button
            key={key}
            type="button"
            onClick={onDetail}
            className={cn(row, "hover:bg-surface-2 transition-colors duration-200")}
          >
            <span className="min-w-0 flex-1 text-[13px] leading-[1.3] font-semibold">
              {item.name}
            </span>
            {item.md && (
              <span className="bg-success-soft text-success-deep flex-none rounded-full px-[7px] py-[3px] text-[11px] leading-none font-bold">
                MD
              </span>
            )}
            {item.retake && (
              <span className="bg-surface-2 text-muted flex-none rounded-full px-[7px] py-[3px] text-[11px] leading-none font-bold">
                재수강
              </span>
            )}
            {past && item.grade && (
              <span className="text-muted flex-none text-xs font-bold tabular-nums">
                {item.grade}
              </span>
            )}
            <span
              className={cn(
                "max-w-[45%] flex-none truncate rounded-full px-[7px] py-[3px] text-[11px] leading-none font-bold",
                pill.className,
              )}
            >
              {pill.text}
            </span>
          </button>
        );
      })}
      {!past && (
        <button
          type="button"
          onClick={onAdd}
          aria-label={`${name}에 담기`}
          aria-haspopup="dialog"
          className="press bg-primary-soft text-primary-strong flex min-h-[34px] items-center justify-center rounded-[9px] text-[13px] font-bold"
        >
          + 담기
        </button>
      )}
      {term.deletable && (
        <button
          type="button"
          onClick={onDelete}
          aria-label={`${name} 삭제`}
          aria-haspopup="dialog"
          className="text-danger min-h-7 self-end px-1 text-xs font-bold transition-opacity duration-150 hover:opacity-70 active:opacity-60"
        >
          학기 삭제
        </button>
      )}
    </section>
  );
}

/**
 * 데스크톱의 내 로드맵 (시안 8b): 학년마다 카드 하나, 그 안에 학기를 위아래로 놓는다. 5학년부터는 오른쪽으로 이어진다.
 * 과목은 이름과 꼬리표만 한 줄로 적고, 줄이나 학기 이름을 누르면 그 학기의 상세가 열린다.
 */
export function YearBoard({
  years,
  fresh,
  keyOf,
  onAdd,
  onDetail,
  onRetry,
  onDelete,
}: {
  years: MainRoadmap["years"];
  /** 방금 추가한 학기의 키 */
  fresh: string | null;
  keyOf: (term: RoadmapTerm) => string;
  onAdd: (term: RoadmapTerm) => void;
  onDetail: (term: RoadmapTerm) => void;
  onRetry: (item: RoadmapItem) => void;
  onDelete: (term: RoadmapTerm) => void;
}) {
  // 방금 추가한 학기가 화면 밖(오른쪽)에 생기면 그쪽으로 넘겨서 보여준다
  const board = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!fresh) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    board.current
      ?.querySelector("[data-fresh]")
      ?.scrollIntoView({ inline: "end", block: "nearest", behavior: still ? "auto" : "smooth" });
    // 새 학기는 목록을 다시 받은 뒤에 나타나므로 학년 수가 바뀔 때도 본다
  }, [fresh, years.length]);
  return (
    // 한 화면에 네 학년이 들어간다. 학기를 추가해 5학년이 생기면 같은 너비로 오른쪽에 이어지고, 옆으로 넘겨 본다 (2026-12-18)
    <div
      ref={board}
      className="grid auto-cols-[calc((100%-36px)/4)] grid-flow-col items-start gap-3 overflow-x-auto overscroll-x-contain pb-1"
    >
      {years.map((year) => (
        <section
          key={year.year}
          aria-label={`${year.year}학년`}
          className="border-line flex min-w-0 flex-col gap-1.5 rounded-[20px] border bg-white px-1 pt-3 pb-1"
        >
          <h2 className="px-2.5 py-1 text-lg font-extrabold tracking-[-0.03em]">{year.year}학년</h2>
          {year.terms.map((term) => (
            <TermSection
              key={keyOf(term)}
              term={term}
              fresh={fresh === keyOf(term)}
              onAdd={() => onAdd(term)}
              onDetail={() => onDetail(term)}
              onRetry={onRetry}
              onDelete={() => onDelete(term)}
            />
          ))}
        </section>
      ))}
    </div>
  );
}
