"use client";

import Link from "next/link";
import { CountUp, Fill, Track } from "@/components/ui";
import type { HomeRoadmap } from "@/types/home";
import { cn } from "@/utils/cn";
import { shortUnitName } from "@/utils/korean";
import { HomeCard } from "./HomeCard";

const link = (
  <Link
    href="/roadmap"
    className="text-primary text-[13px] font-semibold transition-opacity duration-150 active:opacity-60"
  >
    내 로드맵 ›
  </Link>
);

/** 로드맵 달성률: 지금까지 계획한 과목 중 마친 비율과, 학기별 흐름. */
export function RoadmapCard({ roadmap }: { roadmap: HomeRoadmap }) {
  if (roadmap.kind === "explore") {
    return (
      <HomeCard title="탐색 로드맵" aside={link}>
        <p className="text-muted text-[13.5px] leading-[1.4]">
          <b className="text-ink">{roadmap.combos.length}개</b> 조합을 만들어 두었어요.
        </p>
        <ul className="flex flex-col gap-2">
          {roadmap.combos.map((combo) => (
            <li
              key={`${combo.track1}-${combo.track2}`}
              className="bg-surface rounded-[14px] px-3.5 py-3 text-sm font-semibold"
            >
              {shortUnitName(combo.track1)} × {shortUnitName(combo.track2)}
            </li>
          ))}
        </ul>
      </HomeCard>
    );
  }
  return (
    <HomeCard title="로드맵 달성률" aside={link}>
      <div className="flex items-end gap-2.5">
        <span className="text-primary text-[40px] leading-none font-extrabold tracking-[-0.04em] tabular-nums">
          <CountUp value={roadmap.rate ?? 0} />%
        </span>
        <p className="text-muted pb-[3px] text-[13.5px] leading-[1.4]">
          {roadmap.planned > 0 ? (
            <>
              지금까지 계획한 {roadmap.planned}개 중
              <br />
              <b className="text-ink">{roadmap.done}개</b>를 마쳤어요
            </>
          ) : (
            "첫 학기를 마치면 여기에 쌓여요"
          )}
        </p>
      </div>
      <ol
        className="grid gap-1.5"
        style={{ gridTemplateColumns: `repeat(${roadmap.terms.length}, minmax(0, 1fr))` }}
      >
        {roadmap.terms.map((term, i) => (
          <li key={term.label} className="flex flex-col items-center gap-[5px]">
            <Track
              label={`${term.label} 학기: 과목 ${term.planned}개 중 ${term.done}개 마침`}
              className={cn(
                "relative h-[52px] w-full overflow-hidden rounded-lg border-[1.5px]",
                term.state === "future"
                  ? "border-line-strong border-dashed"
                  : "bg-surface-2 border-transparent",
              )}
            >
              {/* 왼쪽 학기부터 차례로 올라간다 */}
              <Fill
                axis="height"
                size={`${term.percent}%`}
                delay={i * 0.05}
                className={cn(
                  "absolute inset-x-0 bottom-0",
                  term.state === "current" ? "bg-primary-light" : "bg-primary",
                )}
              />
            </Track>
            <span
              className={cn(
                "text-[11.5px]",
                term.state === "current"
                  ? "text-primary font-extrabold"
                  : "text-hint font-semibold",
              )}
            >
              {term.label}
            </span>
          </li>
        ))}
      </ol>
      <hr className="border-surface-2" />
      {roadmap.lanes.map((lane) => (
        <div
          key={lane.label}
          className="grid grid-cols-[52px_minmax(0,1fr)_44px] items-center gap-2.5"
        >
          <span className="text-[13.5px] font-semibold">{lane.label}</span>
          <Track
            label={`${lane.label}: 계획한 ${lane.planned}개 중 ${lane.done}개 마침`}
            className="bg-track h-[7px] overflow-hidden rounded-full"
          >
            <Fill
              size={lane.planned > 0 ? `${(lane.done / lane.planned) * 100}%` : "0%"}
              className="bg-primary h-full rounded-full"
            />
          </Track>
          <span className="text-muted text-right text-[13px] font-bold tabular-nums">
            {lane.done}/{lane.planned}
          </span>
        </div>
      ))}
    </HomeCard>
  );
}
