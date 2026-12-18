"use client";

import Image from "next/image";
import Link from "next/link";
import { CountUp, Fill, Track } from "@/components/ui";
import type { HomeRoadmap, RoadmapTerm } from "@/types/home";
import { cn } from "@/utils/cn";

type MainRoadmap = Extract<HomeRoadmap, { kind: "main" }>;

// 길의 좌표는 폭 358 기준이다 (시안 2a). 폭이 바뀌면 그림만 함께 늘고 줄고, 글자 크기는 그대로다.
const W = 358;
const PER_ROW = 4;
const TOP = 50; // 맨 윗길의 높이
const BOTTOM = 72; // 맨 아랫길 아래의 여백
const ROAD = 22;

type Point = { x: number; y: number };

/**
 * 학기를 네 개씩 한 줄에 놓고, 아래에서 위로 구불구불 올라간다.
 * arrived면 마지막 학기에 상상부기가 서 있으므로, 가려지지 않게 깃발을 조금 더 멀리 세운다.
 * 첫 줄은 왼쪽에서 오른쪽으로, 다음 줄은 오른쪽에서 왼쪽으로 간다. 길 끝에는 졸업 깃발이 있다.
 */
function layout(count: number, rowGap: number, arrived: boolean) {
  const rows = Math.ceil(count / PER_ROW);
  const height = TOP + rowGap * (rows - 1) + BOTTOM;
  const bend = rowGap / 2;
  const left = 35 + bend; // 왼쪽에서 꺾이는 줄이 시작하는 곳
  const right = 323 - bend;
  const yOf = (row: number) => TOP + rowGap * (rows - 1 - row);
  const points: Point[] = Array.from({ length: count }, (_, i) => {
    const row = Math.floor(i / PER_ROW);
    const forward = row % 2 === 0;
    const from = forward ? (row === 0 ? 40 : left) : right;
    const to = forward ? right : row === rows - 1 ? 62 : left;
    return { x: from + ((to - from) * (i % PER_ROW)) / (PER_ROW - 1), y: yOf(row) };
  });
  /** index번째 학기까지의 길. 끝까지 가면 깃발이 있는 곳까지 잇는다 */
  const path = (index: number, flag: boolean) => {
    let d = `M22 ${yOf(0)}`;
    for (let row = 0; row < Math.floor(index / PER_ROW); row += 1) {
      const forward = row % 2 === 0;
      d += `H${forward ? right : left}A${bend} ${bend} 0 0 ${forward ? 0 : 1} ${forward ? right : left} ${yOf(row + 1)}`;
    }
    return `${d}H${flag ? end.x : points[index].x}`;
  };
  const last = points[count - 1];
  const end = { x: last.x + (rows % 2 === 0 ? -32 : arrived ? 56 : 32), y: last.y };
  return { height, points, path, end };
}

/** 덜 채운 학기의 동그라미: 마친 만큼만 부채꼴로 채운다. */
function pie({ x, y }: Point, ratio: number): string {
  const r = 8.4;
  const a = 2 * Math.PI * ratio;
  return `M${x} ${y}V${y - r}A${r} ${r} 0 ${ratio > 0.5 ? 1 : 0} 1 ${x + r * Math.sin(a)} ${y - r * Math.cos(a)}Z`;
}

const short = (term: RoadmapTerm) => term.state === "past" && term.done < term.planned;

function Node({ term, at }: { term: RoadmapTerm; at: Point }) {
  if (term.state === "current") {
    return (
      <circle cx={at.x} cy={at.y} r="13.5" strokeWidth="4" className="stroke-primary fill-white" />
    );
  }
  if (term.state === "future") {
    return (
      <circle cx={at.x} cy={at.y} r="11.5" strokeWidth="3" className="stroke-plan fill-white" />
    );
  }
  if (short(term)) {
    return (
      <>
        <circle cx={at.x} cy={at.y} r="12" strokeWidth="3" className="stroke-primary fill-white" />
        {term.done > 0 && (
          <path d={pie(at, term.done / term.planned)} className="fill-primary-strong" />
        )}
      </>
    );
  }
  return (
    <>
      <circle
        cx={at.x}
        cy={at.y}
        r="11.5"
        strokeWidth="3"
        className="stroke-primary fill-primary-strong"
      />
      <path
        d={`M${at.x - 4.5} ${at.y + 0.4}l3.2 3.2 5.9-6.6`}
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="stroke-white"
      />
    </>
  );
}

/** 로드맵 달성률(시안 2a): 졸업까지 이어지는 길. 지금 학기에 상상부기가 서 있고, 지나온 학기는 채운 만큼 칠해진다. */
export function RoadCard({ roadmap }: { roadmap: MainRoadmap }) {
  const { terms } = roadmap;
  const now = terms.findIndex((term) => term.state === "current");
  const here = now === -1 ? terms.length - 1 : now;
  const topRow = Math.floor(here / PER_ROW) === Math.ceil(terms.length / PER_ROW) - 1;
  // 상상부기가 아랫줄에 있으면 윗길을 가리지 않게 작게 그리고 줄 사이를 넓힌다
  const bugi = topRow ? 118 : 74;
  const { height, points, path, end } = layout(
    terms.length,
    topRow ? 86 : 120,
    here === terms.length - 1,
  );
  const at = points[here];
  // 왼쪽 끝의 깃발 옆에 서면 오른쪽으로 조금 비켜선다
  const left = at.x - bugi * (end.x < at.x && here === terms.length - 1 ? 0.14 : 0.32);
  // 상상부기가 왼쪽 위에 있으면 달성률을 오른쪽에 적는다
  const aside = topRow && left < 136;
  const pct = (value: number, of: number) => `${(value / of) * 100}%`;

  return (
    <section className="overflow-hidden rounded-[20px] bg-white">
      <div className="bg-road-sky relative pt-[136px]">
        <h2 className="text-road-text absolute top-4 left-5 text-[13.5px] font-bold">
          로드맵 달성률
        </h2>
        <Link
          href="/roadmap"
          className="text-primary-strong absolute top-4 right-[18px] text-[13px] font-bold transition-opacity duration-150 after:absolute after:-inset-x-3 after:-inset-y-3.5 active:opacity-60"
        >
          내 로드맵 ›
        </Link>
        <div
          className={cn(
            "absolute top-9 flex flex-col gap-1",
            aside ? "right-[18px] items-end text-right" : "left-5",
          )}
        >
          <span className="text-primary-strong text-[42px] leading-none font-extrabold tracking-[-0.05em] tabular-nums">
            <CountUp value={roadmap.rate ?? 0} />%
          </span>
          <p className="text-road-text text-[13px] leading-[1.4]">
            {roadmap.planned > 0 ? (
              <>
                전체 계획 {roadmap.planned}개 중
                <br />
                <b className="text-ink">{roadmap.done}개</b>를 마쳤어요
              </>
            ) : (
              "첫 학기를 마치면 여기에 쌓여요"
            )}
          </p>
        </div>
        <div className="relative" style={{ aspectRatio: `${W} / ${height}` }}>
          <svg
            viewBox={`0 0 ${W} ${height}`}
            fill="none"
            aria-hidden="true"
            className="absolute inset-0 size-full"
          >
            <path
              d={`M0 ${height}V76C70 100 130 90 190 68S310 20 ${W} 36V${height}Z`}
              className="fill-road-far"
            />
            <path
              d={`M0 ${height}V${height - 46}C80 ${height - 72} 150 ${height - 30} 220 ${height - 52}S320 ${height - 82} ${W} ${height - 68}V${height}Z`}
              className="fill-road-near"
            />
            <path
              d={path(terms.length - 1, true)}
              strokeWidth={ROAD}
              strokeLinecap="round"
              className="stroke-white"
            />
            <path
              d={path(here, false)}
              strokeWidth={ROAD}
              strokeLinecap="round"
              className="stroke-primary"
            />
            <path
              d={path(terms.length - 1, true)}
              strokeWidth="2"
              strokeDasharray="6 8"
              className="stroke-white/55"
            />
            {terms.map((term, i) => (
              <Node key={term.label} term={term} at={points[i]} />
            ))}
            <path
              d={`M${end.x} ${end.y - 4}v-42`}
              strokeWidth="3.5"
              strokeLinecap="round"
              className="stroke-primary-strong"
            />
            <path d={`M${end.x} ${end.y - 47}l22 8.5-22 9z`} className="fill-road-flag" />
          </svg>
          <Image
            src="/sangsangbugi.png"
            alt=""
            width={226}
            height={320}
            sizes="84px"
            priority
            className="absolute h-auto"
            style={{
              left: pct(left, W),
              top: pct(at.y - 4 - bugi, height),
              width: pct((bugi * 226) / 320, W),
            }}
          />
          <ol>
            {terms.map((term, i) => (
              <li
                key={term.label}
                className={cn(
                  "absolute flex -translate-x-1/2 flex-col items-center gap-0.5 text-[12.5px] leading-none",
                  term.state === "current"
                    ? "text-primary-strong font-extrabold"
                    : "text-road-text font-bold",
                )}
                style={{ left: pct(points[i].x, W), top: pct(points[i].y + 21, height) }}
              >
                <span aria-hidden="true">{term.label}</span>
                {short(term) && (
                  <span aria-hidden="true" className="text-road-short font-extrabold tabular-nums">
                    {term.done}/{term.planned}
                  </span>
                )}
                <span className="sr-only">
                  {term.label} 학기: 과목 {term.planned}개 중 {term.done}개 마침
                </span>
              </li>
            ))}
          </ol>
        </div>
      </div>
      <div className="flex flex-col gap-3 px-5 pt-4 pb-[18px]">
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
      </div>
    </section>
  );
}
