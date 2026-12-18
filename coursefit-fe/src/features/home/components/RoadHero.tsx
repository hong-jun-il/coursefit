"use client";

import Image from "next/image";
import Link from "next/link";
import { CountUp } from "@/components/ui";
import type { HomeRoadmap, RoadmapTerm } from "@/types/home";
import type { StudentBrief } from "@/types/onboarding";
import { cn } from "@/utils/cn";

type MainRoadmap = Extract<HomeRoadmap, { kind: "main" }>;
type Point = { x: number; y: number };

// 그림의 좌표는 800×352 기준이다 (시안 8a). 카드의 폭이 바뀌면 그림만 함께 늘고 줄고, 글자 크기는 그대로다.
const W = 800;
const H = 352;
/** 길이 지나는 점들: 왼쪽 아래에서 오른쪽 위의 깃발까지 완만하게 굽이친다 */
export const ROAD: [number, number][] = [
  [250, 259.6],
  [259.7, 253],
  [269.4, 246.6],
  [279, 240.6],
  [288.7, 234.9],
  [298.4, 229.6],
  [308.1, 224.9],
  [317.8, 220.7],
  [327.4, 217.1],
  [337.1, 214],
  [346.8, 211.6],
  [356.5, 209.8],
  [366.2, 208.6],
  [375.8, 208.1],
  [385.5, 208],
  [395.2, 208.5],
  [404.9, 209.5],
  [414.6, 210.9],
  [424.2, 212.6],
  [433.9, 214.6],
  [443.6, 216.8],
  [453.3, 219.1],
  [463, 221.4],
  [472.6, 223.7],
  [482.3, 225.9],
  [492, 227.9],
  [501.7, 229.5],
  [511.4, 230.8],
  [521, 231.7],
  [530.7, 232.1],
  [540.4, 232],
  [550.1, 231.3],
  [559.8, 230],
  [569.4, 228.1],
  [579.1, 225.6],
  [588.8, 222.4],
  [598.5, 218.7],
  [608.2, 214.4],
  [617.8, 209.5],
  [627.5, 204.2],
  [637.2, 198.4],
  [646.9, 192.3],
  [656.6, 185.9],
  [666.2, 179.2],
  [675.9, 172.5],
  [685.6, 165.6],
  [695.3, 158.8],
  [705, 152.2],
  [714.6, 145.7],
  [724.3, 139.4],
  [734, 133.5],
];
/** 첫 학기와 마지막 학기가 서는 자리 */
const FIRST_X = 260.9;
const LAST_X = 709.8;
const END = { x: 734, y: 133.5 };
/** 상상부기의 크기 */
const BUGI_H = 146;
const BUGI_W = (BUGI_H * 226) / 320;

/** 길 위에서 x에 해당하는 높이 */
function yAt(x: number): number {
  const next = ROAD.findIndex(([px]) => px >= x);
  if (next <= 0) return ROAD[next === 0 ? 0 : ROAD.length - 1][1];
  const [x0, y0] = ROAD[next - 1];
  const [x1, y1] = ROAD[next];
  return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
}

/** 길의 처음부터 x까지 */
function roadTo(x: number): string {
  const passed = ROAD.filter(([px]) => px < x);
  return `M${[...passed, [x, yAt(x)]].map(([px, py]) => `${px} ${py}`).join("L")}`;
}

/** 덜 채운 학기의 동그라미: 마친 만큼만 부채꼴로 채운다. */
function pie({ x, y }: Point, ratio: number): string {
  const r = 9.4;
  const a = 2 * Math.PI * ratio;
  return `M${x} ${y}V${y - r}A${r} ${r} 0 ${ratio > 0.5 ? 1 : 0} 1 ${x + r * Math.sin(a)} ${y - r * Math.cos(a)}Z`;
}

const short = (term: RoadmapTerm) => term.state === "past" && term.done < term.planned;

function Node({ term, at }: { term: RoadmapTerm; at: Point }) {
  if (term.state === "current") {
    return (
      <circle cx={at.x} cy={at.y} r="15" strokeWidth="4" className="stroke-primary fill-white" />
    );
  }
  if (term.state === "future") {
    return <circle cx={at.x} cy={at.y} r="13" strokeWidth="3" className="stroke-plan fill-white" />;
  }
  if (short(term)) {
    return (
      <>
        <circle cx={at.x} cy={at.y} r="13" strokeWidth="3" className="stroke-primary fill-white" />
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
        r="13"
        strokeWidth="3"
        className="stroke-primary fill-primary-strong"
      />
      <path
        d={`M${at.x - 5} ${at.y + 0.5}l3.6 3.6 6.6-7.4`}
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="stroke-white"
      />
    </>
  );
}

const pct = (value: number, of: number) => `${(value / of) * 100}%`;

/**
 * 데스크톱 홈의 맨 위 (시안 8a): 이름과 트랙, 로드맵 달성률, 졸업까지 한 줄로 이어지는 길.
 * 지금 학기에 상상부기가 서 있고, 지나온 학기는 채운 만큼 칠해진다. 탐색 로드맵만 있으면 길 없이 이름만 보여준다.
 */
export function RoadHero({
  student,
  roadmap,
}: {
  student: StudentBrief;
  roadmap: MainRoadmap | null;
}) {
  const { track1, track2 } = student.program;
  const tracks = [track1, track2].filter((t) => t !== null);
  const terms = roadmap?.terms ?? [];
  const now = terms.findIndex((term) => term.state === "current");
  const here = now === -1 ? terms.length - 1 : now;
  const points: Point[] = terms.map((_, i) => {
    const x = terms.length > 1 ? FIRST_X + ((LAST_X - FIRST_X) * i) / (terms.length - 1) : LAST_X;
    return { x, y: yAt(x) };
  });
  const at = points[here];

  return (
    <section
      className="bg-road-sky relative min-h-[300px] overflow-hidden rounded-[20px]"
      style={{ aspectRatio: `${W} / ${H}` }}
    >
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="xMaxYMax meet"
        fill="none"
        aria-hidden="true"
        className="absolute inset-0 size-full"
      >
        <path
          d={`M0 ${H}V256C128 292 240 288 368 260S640 176 ${W} 202V${H}Z`}
          className="fill-road-far"
        />
        <path
          d={`M0 ${H}V322C176 288 320 338 480 306S704 268 ${W} 290V${H}Z`}
          className="fill-road-near"
        />
        {roadmap && at && (
          <>
            <path
              d={roadTo(END.x)}
              strokeWidth="24"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="stroke-white"
            />
            <path
              d={roadTo(at.x)}
              strokeWidth="24"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="stroke-primary"
            />
            <path
              d={roadTo(END.x)}
              strokeWidth="2"
              strokeDasharray="7 9"
              className="stroke-white/55"
            />
            {terms.map((term, i) => (
              <Node key={term.label} term={term} at={points[i]} />
            ))}
            <path
              d={`M${END.x} ${END.y - 3.5}v-50`}
              strokeWidth="4"
              strokeLinecap="round"
              className="stroke-primary-strong"
            />
            <path d={`M${END.x} ${END.y - 55.5}l26 10-26 11z`} className="fill-road-flag" />
          </>
        )}
      </svg>
      {roadmap && at && (
        <>
          <Image
            src="/sangsangbugi.png"
            alt=""
            width={226}
            height={320}
            sizes="110px"
            priority
            className="absolute h-auto"
            style={{
              left: pct(at.x + 6 - BUGI_W / 2, W),
              top: pct(at.y - 14 - BUGI_H, H),
              width: pct(BUGI_W, W),
            }}
          />
          <ol>
            {terms.map((term, i) => (
              <li
                key={term.label}
                className={cn(
                  "absolute flex -translate-x-1/2 flex-col items-center gap-1 text-[13px] leading-none",
                  term.state === "current"
                    ? "text-primary-strong font-extrabold"
                    : "text-road-text font-bold",
                )}
                style={{ left: pct(points[i].x, W), top: pct(points[i].y + 24, H) }}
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
        </>
      )}
      <div className="absolute top-[26px] left-7 flex flex-col gap-1">
        <h1 className="text-[26px] font-extrabold tracking-[-0.03em] whitespace-nowrap">
          {student.name}님
        </h1>
        <p className="text-road-text text-[14.5px] font-semibold">
          {student.admission_unit.name} · {student.year}학년 {student.term}학기
        </p>
        {tracks.length > 0 && (
          <ul className="flex flex-wrap gap-1.5 pt-2">
            {tracks.map((track, i) => (
              <li
                key={track.id}
                className="text-primary-strong rounded-lg bg-white px-2.5 py-[5px] text-[12.5px] font-bold whitespace-nowrap"
              >
                {tracks.length > 1 ? `${i + 1}트랙 ` : ""}
                {track.name}
              </li>
            ))}
          </ul>
        )}
      </div>
      {roadmap && (
        <div className="absolute bottom-[26px] left-7 flex flex-col gap-0.5">
          <h2 className="text-road-text text-[13.5px] font-bold">로드맵 달성률</h2>
          <span className="text-primary text-[60px] leading-none font-extrabold tracking-[-0.05em] tabular-nums">
            <CountUp value={roadmap.rate ?? 0} />%
          </span>
          <p className="text-road-text pt-1.5 text-sm font-medium">
            {roadmap.planned > 0 ? (
              <>
                전체 계획 {roadmap.planned}개 중{" "}
                <b className="text-ink font-extrabold">{roadmap.done}개</b>를 마쳤어요
              </>
            ) : (
              "첫 학기를 마치면 여기에 쌓여요"
            )}
          </p>
        </div>
      )}
      <Link
        href="/roadmap"
        className="press absolute top-5 right-[22px] flex h-9 items-center gap-1.5 rounded-xl bg-white pr-3 pl-3.5 text-sm font-bold"
      >
        내 로드맵
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M9.5 6l6 6-6 6" />
        </svg>
      </Link>
    </section>
  );
}
