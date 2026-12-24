"use client";

import { motion } from "motion/react";
import type { CSSProperties } from "react";
import { CloseIcon } from "@/components/ui/icons";
import { AnimatePresence } from "@/components/ui/motion";
import { cn } from "@/utils/cn";

const DAYS = ["월", "화", "수", "목", "금", "토", "일"];
/** 강의 칸의 색 다섯 쌍 (globals.css의 --color-tt1 ~ tt5). 클래스 이름을 그대로 적어야 Tailwind가 만들어 준다 */
const TONES = [
  { block: "bg-tt1 text-tt1-ink", ink: "text-tt1-ink", dot: "bg-tt1-ink" },
  { block: "bg-tt2 text-tt2-ink", ink: "text-tt2-ink", dot: "bg-tt2-ink" },
  { block: "bg-tt3 text-tt3-ink", ink: "text-tt3-ink", dot: "bg-tt3-ink" },
  { block: "bg-tt4 text-tt4-ink", ink: "text-tt4-ink", dot: "bg-tt4-ink" },
  { block: "bg-tt5 text-tt5-ink", ink: "text-tt5-ink", dot: "bg-tt5-ink" },
];

/** 시간표에 그릴 칸 하나. start와 end는 0시부터 센 분이다 */
export type Block = {
  key: string;
  name: string;
  /** 이름 아래의 작은 글 (강의실) */
  sub?: string;
  /** 그 아래에 적는 교수 이름 */
  prof?: string;
  day: number;
  start: number;
  end: number;
  /** 색 번호 (toneClass). 미리보기는 쓰지 않는다 */
  tone?: number;
  onClick?: () => void;
  /** 주면 마우스를 올렸을 때 칸의 오른쪽 위에 빼는 단추가 나온다. 데스크톱에서만 준다 */
  onRemove?: () => void;
};

/** 담은 순서대로 색을 돌려 쓴다. 이웃한 과목이 같은 색이 되지 않게 한다. */
export function toneClass(index: number): string {
  return TONES[index % TONES.length].block;
}

/** 그 색 번호의 글자색으로 칠한 점. 목록에서 과목 앞에 둔다 */
export function dotClass(index: number): string {
  return TONES[index % TONES.length].dot;
}

type Timed = {
  id: number;
  name: string;
  section: string;
  professor: string;
  times: { day: number; start: number; end: number; place: string }[];
};

/**
 * 분반들을 시간표의 칸으로 바꾼다. 수업 한 번이 칸 하나이고, 색은 분반의 순서대로 돌려 쓴다.
 * more로 분반마다 누르는 동작 같은 것을 더한다.
 */
export function sectionBlocks<S extends Timed>(
  sections: S[],
  more?: (section: S) => Partial<Block>,
): Block[] {
  return sections.flatMap((section, index) =>
    section.times.map((time) => ({
      key: `${section.id}-${time.day}-${time.start}`,
      name: `${section.name} ${section.section}`,
      sub: time.place,
      prof: section.professor,
      day: time.day,
      start: time.start,
      end: time.end,
      tone: index,
      ...more?.(section),
    })),
  );
}

/** 칸 안의 글: 과목과 분반, 강의실, 교수. 담은 칸과 미리 보는 칸이 같은 모양으로 쓴다. 표가 낮으면 이름만 적는다. */
function BlockText({ block, compact }: { block: Block; compact: boolean }) {
  const small = "text-[10px] opacity-80 lg:text-[11.5px] lg:font-medium";
  return (
    <>
      <span
        className={cn(
          "leading-[1.25] font-bold break-all lg:text-[12.5px] lg:leading-[1.3] lg:font-extrabold lg:tracking-[-0.02em] lg:[overflow-wrap:anywhere] lg:break-keep",
          compact ? "text-[10.5px]" : "text-[11.5px]",
        )}
      >
        {block.name}
      </span>
      {!compact && block.sub && <span className={small}>{block.sub}</span>}
      {!compact && block.prof && <span className={small}>{block.prof}</span>}
    </>
  );
}

/** 가장 이른 시작 시각과 가장 늦은 끝 시각으로, 표에 그릴 시간 수를 센다 (기본은 9시~6시). */
function hourRange(blocks: Block[]): { from: number; to: number } {
  return {
    from: Math.min(9, ...blocks.map((block) => Math.floor(block.start / 60))),
    to: Math.max(18, ...blocks.map((block) => Math.ceil(block.end / 60))),
  };
}

/**
 * 한 주의 시간표 (시안 5a, 8e-1). 평일 9시~6시를 기본으로 두고, 더 이른·늦은 수업이나 주말 수업이 있으면 그만큼 늘린다.
 * previews는 강의 찾기에서 고르고 있는 분반이다. 담은 칸과 글은 같고, 흰 바탕에 점선 테두리로만 구별한다 (2026-12-18).
 *
 * 칸의 자리는 표 높이의 비율(%)로 잡는다. 표의 높이만 바꾸면 줄과 칸이 함께 따라 움직인다.
 */
export function WeekGrid({
  blocks,
  previews = [],
  rowH,
  fit,
  compact = false,
}: {
  blocks: Block[];
  previews?: Block[];
  /** 한 시간의 높이(px) */
  rowH: number;
  /** 표가 들어갈 자리의 높이 (CSS 길이). 주면 그 자리에 맞추되 rowH보다 커지지는 않는다 */
  fit?: string;
  /** 표가 낮을 때: 글자를 줄이고 강의실을 뺀다 */
  compact?: boolean;
}) {
  const { from, to } = hourRange([...blocks, ...previews]);
  const dayCount = Math.max(5, ...[...blocks, ...previews].map((block) => block.day + 1));
  const hours = Array.from({ length: to - from }, (_, i) => from + i);
  const days = DAYS.slice(0, dayCount);
  const columns = { "--tt-cols": `repeat(${dayCount}, minmax(0, 1fr))` } as CSSProperties;
  const full = hours.length * rowH;
  const height = fit ? `clamp(${hours.length * 22}px, ${fit}, ${full}px)` : `${full}px`;
  const minutes = hours.length * 60;
  const place = (block: Block) => ({
    top: `${((block.start - from * 60) / minutes) * 100}%`,
    height: `calc(${((block.end - block.start) / minutes) * 100}% - 2px)`,
  });

  // 강의 찾기를 열어 표의 높이가 바뀔 때 뚝 줄지 않게 한다
  const glide = "transition-[height] duration-300 ease-out motion-reduce:transition-none";
  const grid =
    "grid grid-cols-[28px_var(--tt-cols)] gap-[3px] lg:grid-cols-[34px_var(--tt-cols)] lg:gap-0";

  return (
    <div className="flex flex-col" style={columns}>
      <div className={cn(grid, "pb-1.5 lg:pb-0")}>
        <span />
        {days.map((day) => (
          <span
            key={day}
            className="text-muted lg:text-ink lg:border-line text-center text-[13px] font-bold lg:border-b lg:pt-0.5 lg:pb-3 lg:text-[14.5px] lg:font-extrabold"
          >
            {day}
          </span>
        ))}
      </div>
      <div className={grid}>
        <div className={cn("flex flex-col", glide)} style={{ height }} aria-hidden="true">
          {hours.map((hour) => (
            <span
              key={hour}
              className="text-hint lg:text-muted min-h-0 flex-1 pr-1 text-right text-[11px] tabular-nums lg:pt-1 lg:pr-2.5 lg:text-[12.5px] lg:font-semibold"
            >
              {hour > 12 ? hour - 12 : hour}
            </span>
          ))}
        </div>
        {days.map((day, index) => (
          <div
            key={day}
            className={cn(
              "bg-tt-col lg:border-surface-2 relative rounded-[10px] lg:rounded-none lg:bg-transparent",
              index > 0 && "lg:border-l",
              glide,
            )}
            style={{
              height,
              // 시간마다의 가로줄. 표 높이의 비율로 그려서 높이와 함께 움직인다
              backgroundImage:
                "linear-gradient(to bottom, transparent calc(100% - 1px), var(--color-track-soft) calc(100% - 1px))",
              backgroundSize: `100% ${100 / hours.length}%`,
            }}
          >
            <AnimatePresence initial={false}>
              {blocks
                .filter((block) => block.day === index)
                .map((block) => (
                  <motion.div
                    key={block.key}
                    style={place(block)}
                    initial={{ opacity: 0, scale: 0.92 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.92, transition: { duration: 0.15 } }}
                    transition={{ duration: 0.2, ease: "easeOut" }}
                    className={cn(
                      "group/block absolute inset-x-0.5 lg:inset-x-[3px]",
                      !block.onClick && "pointer-events-none",
                    )}
                  >
                    <motion.button
                      type="button"
                      tabIndex={block.onClick ? undefined : -1}
                      onClick={block.onClick}
                      whileHover={block.onClick ? { filter: "brightness(0.96)" } : undefined}
                      whileTap={block.onClick ? { scale: 0.97 } : undefined}
                      transition={{ duration: 0.2, ease: "easeOut" }}
                      className={cn(
                        "flex size-full flex-col gap-0.5 overflow-hidden rounded-lg px-[5px] py-1 text-left lg:rounded-[10px] lg:px-[11px] lg:py-2",
                        toneClass(block.tone ?? 0),
                      )}
                    >
                      <BlockText block={block} compact={compact} />
                    </motion.button>
                    {/* 마우스가 있는 기기에서만 둔다. 손가락으로는 보이지 않는 단추를 잘못 누를 수 있다 */}
                    {block.onRemove && (
                      <button
                        type="button"
                        aria-label={`${block.name} 빼기`}
                        onClick={block.onRemove}
                        // 바탕 없이 칸의 글자색 X만 둔다. 올리면 또렷해진다
                        className={cn(
                          "absolute top-1 right-1 hidden size-[22px] items-center justify-center opacity-0 transition-opacity duration-150 group-hover/block:opacity-60 hover:opacity-100! focus-visible:opacity-100 lg:top-1.5 lg:right-1.5 [@media(hover:hover)]:flex",
                          TONES[(block.tone ?? 0) % TONES.length].ink,
                        )}
                      >
                        <CloseIcon size={13} />
                      </button>
                    )}
                  </motion.div>
                ))}
              {previews
                .filter((block) => block.day === index)
                .map((block) => (
                  <motion.div
                    key={block.key}
                    style={place(block)}
                    initial={{ opacity: 0, scale: 0.92 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, transition: { duration: 0.12 } }}
                    transition={{ duration: 0.18, ease: "easeOut" }}
                    className="border-primary text-primary-strong absolute inset-x-0.5 z-[1] flex flex-col gap-0.5 overflow-hidden rounded-lg border-[1.5px] border-dashed bg-white px-[3.5px] py-[2.5px] text-left lg:inset-x-[3px] lg:rounded-[10px] lg:border-2 lg:px-[9px] lg:py-1.5"
                  >
                    <span className="sr-only">미리보기</span>
                    <BlockText block={block} compact={compact} />
                  </motion.div>
                ))}
            </AnimatePresence>
          </div>
        ))}
      </div>
    </div>
  );
}
