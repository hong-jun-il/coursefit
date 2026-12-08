"use client";

import { AnimatePresence } from "motion/react";
import Link from "next/link";
import { useCallback, useState } from "react";
import { CountUp, Fill, Intro, Rise, Track } from "@/components/ui";
import type { MainRoadmap } from "@/types/roadmap";
import { credits } from "@/utils/format";
import { shortUnitName } from "@/utils/korean";
import { AddSheet } from "./AddSheet";
import { Pending } from "./Pending";
import { TermCard } from "./TermCard";
import { TermSheet } from "./TermSheet";

const share = (value: number, total: number) =>
  `${Math.max(0, Math.min(100, (value / total) * 100))}%`;

/** 3a-2 확정 로드맵: 평점과 학점, 학년별 학기 칸. */
export function MainRoadmapView({
  data,
  intro,
}: {
  data: MainRoadmap;
  /** 등장 효과를 틀지 */
  intro: boolean;
}) {
  const [open, setOpen] = useState<{ year: number; term: number } | null>(null);
  const [adding, setAdding] = useState(false);
  const close = useCallback(() => {
    setOpen(null);
    setAdding(false);
  }, []);
  // 담기 시트를 닫으면 학기 상세로 돌아간다
  const closeAdd = useCallback(() => setAdding(false), []);
  const openAdd = useCallback(() => setAdding(true), []);
  const { summary, student } = data;
  const tracks = [student.program.track1, student.program.track2].filter((t) => t !== null);
  const terms = data.years.flatMap((y) => y.terms);
  // 서버에서 다시 받은 값으로 열려 있는 학기를 찾는다 (빼기를 하면 내용이 바뀐다)
  const opened = open ? terms.find((t) => t.year === open.year && t.term === open.term) : undefined;

  return (
    <div className="flex flex-1 flex-col">
      <Intro play={intro} className="flex flex-1 flex-col">
        <div className="flex items-center gap-2.5 px-5 pt-3">
          <h1 className="flex-none text-2xl font-extrabold tracking-[-0.03em]">로드맵</h1>
          {tracks.length > 0 && (
            <span className="bg-primary-soft text-primary-strong min-w-0 truncate rounded-lg px-[9px] py-[5px] text-[12.5px] font-bold">
              {tracks.map((t) => shortUnitName(t.name)).join(" × ")}
            </span>
          )}
          <Pending className="border-primary-line text-primary-strong ml-auto flex min-h-11 flex-none items-center gap-1 rounded-xl border px-3 text-[13.5px] font-bold">
            선배 로드맵 ›
          </Pending>
        </div>
        <Rise>
          <section
            aria-label="이수 현황"
            className="bg-primary-soft mx-5 mt-3.5 flex flex-col gap-3 rounded-[18px] px-[18px] py-4"
          >
            <div className="flex items-end justify-between">
              <div className="flex flex-col gap-0.5">
                <span className="text-primary-strong text-[12.5px] font-semibold">전체 평점</span>
                <span className="text-primary-ink text-[28px] leading-[1.1] font-extrabold tracking-[-0.03em]">
                  {summary.gpa !== null ? (
                    <CountUp value={summary.gpa} decimals={2} format={(n) => n.toFixed(2)} />
                  ) : (
                    "-"
                  )}
                  <span className="text-[13px] font-semibold tracking-normal">
                    {" "}
                    / {summary.gpa_max}
                  </span>
                </span>
              </div>
              <div className="flex flex-col items-end gap-0.5">
                <span className="text-primary-strong text-[12.5px] font-semibold">이수 학점</span>
                <span className="text-primary-ink text-[28px] leading-[1.1] font-extrabold tracking-[-0.03em]">
                  <CountUp
                    value={summary.earned}
                    decimals={Number.isInteger(summary.earned) ? 0 : 1}
                    format={credits}
                  />
                  <span className="text-[13px] font-semibold tracking-normal">
                    {" "}
                    / {summary.required}
                  </span>
                </span>
              </div>
            </div>
            <Track
              label={`${summary.required}학점 중 이수 ${credits(summary.earned)}, 이번 학기 ${credits(summary.in_progress)}, 계획 ${credits(summary.planned)}학점`}
              className="flex h-2 overflow-hidden rounded-full bg-white"
            >
              <Fill size={share(summary.earned, summary.required)} className="bg-primary" />
              <Fill
                size={share(summary.in_progress, summary.required)}
                delay={0.1}
                className="bg-progress"
              />
              <Fill
                size={share(summary.planned, summary.required)}
                delay={0.2}
                className="bg-plan"
              />
            </Track>
            <div className="text-primary-strong flex items-center gap-2.5 text-[12.5px]">
              <span className="flex items-center gap-1">
                <span className="bg-primary size-2 rounded-xs" />
                이수 {credits(summary.earned)}
              </span>
              <span className="flex items-center gap-1">
                <span className="bg-progress size-2 rounded-xs" />
                이번 학기 {credits(summary.in_progress)}
              </span>
              <span className="flex items-center gap-1">
                <span className="bg-plan size-2 rounded-xs" />
                계획 {credits(summary.planned)}
              </span>
              <span className="text-primary-ink ml-auto text-[13px] font-bold">
                {summary.remaining > 0 ? `${credits(summary.remaining)}학점 남음` : "모두 채웠어요"}
              </span>
            </div>
          </section>
        </Rise>
        <div className="flex flex-col gap-3.5 px-5 pt-4">
          {data.years.map((year) => (
            <Rise key={year.year}>
              <section className="flex flex-col gap-1.5">
                <h2 className="text-muted text-[13px] font-bold">{year.year}학년</h2>
                <div className="grid grid-cols-2 gap-2">
                  {year.terms.map((term) => (
                    <TermCard
                      key={term.term}
                      term={term}
                      onOpen={() => setOpen({ year: term.year, term: term.term })}
                    />
                  ))}
                </div>
              </section>
            </Rise>
          ))}
        </div>
        <div className="mx-5 mt-auto pt-3.5 pb-2">
          <div className="border-line border-t">
            <Pending className="text-primary-strong flex min-h-[52px] w-full items-center gap-2.5 text-left">
              <span className="flex-1 text-[14.5px] font-bold">
                선배들은 이번 학기를 어떻게 보냈을까
              </span>
              <span className="text-lg">›</span>
            </Pending>
          </div>
          <Link
            href="/roadmap/track-change"
            className="border-line text-primary-strong flex min-h-[52px] items-center gap-2.5 border-t transition-opacity duration-150 active:opacity-60"
          >
            <span className="flex flex-1 flex-wrap items-baseline gap-x-2">
              <span className="text-[14.5px] font-bold">트랙 바꿔보기</span>
              <span className="text-muted text-[12.5px]">
                바꾸면 졸업이 어떻게 달라지는지 미리 봐요
              </span>
            </span>
            <span className="text-lg">›</span>
          </Link>
        </div>
      </Intro>
      {/* 학기 상세는 화면 전체를 덮으므로 등장 효과의 틀 밖에 둔다 */}
      <AnimatePresence>
        {opened && !adding && (
          <TermSheet
            key={`${opened.year}-${opened.term}`}
            term={opened}
            onClose={close}
            onAdd={openAdd}
          />
        )}
        {opened && adding && (
          <AddSheet
            key={`add-${opened.year}-${opened.term}`}
            term={opened}
            onClose={closeAdd}
            upcoming={opened === terms.find((t) => t.state === "planned")}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
