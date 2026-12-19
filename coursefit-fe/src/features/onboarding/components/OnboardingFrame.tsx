"use client";

import Image from "next/image";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { OnboardingHeader } from "@/components/layout/OnboardingHeader";
import { Logo } from "@/components/ui/Logo";
import { ROAD } from "@/features/home/components/RoadHero";

// 로그인 화면의 그림은 760×620 기준이다 (시안 8i). 홈의 길을 옆으로 늘려 아래쪽에 놓는다.
const W = 760;
const H = 620;
const SCENE = ROAD.map(([x, y]) => [40 + (x - 250) * 1.3512, y + 268] as const);
const PATH = `M${SCENE.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}`;
/** 길 위의 학기 여덟 개. 여섯 번째까지 지나온 것으로 그린다 */
const STOPS = [54.7, 141.4, 228, 314.7, 401.3, 488, 574.6, 661.3].map((x) => {
  const next = SCENE.findIndex(([px]) => px >= x);
  const [x0, y0] = SCENE[Math.max(0, next - 1)];
  const [x1, y1] = SCENE[next];
  return { x, y: y0 + ((y1 - y0) * (x - x0)) / (x1 - x0 || 1) };
});
const HERE = 5;
const PASSED = `M${[...SCENE.filter(([x]) => x < STOPS[HERE].x), [STOPS[HERE].x, STOPS[HERE].y]]
  .map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`)
  .join("L")}`;

/** 로그인 화면 오른쪽의 그림: 졸업까지 이어지는 길과 상상부기. 꾸밈이라 읽어 주지 않는다. */
function Scene() {
  return (
    <div
      aria-hidden="true"
      className="bg-road-sky sticky top-0 hidden h-dvh overflow-hidden lg:block"
    >
      <div className="absolute right-0 bottom-0 w-full" style={{ aspectRatio: `${W} / ${H}` }}>
        <svg viewBox={`0 0 ${W} ${H}`} fill="none" className="absolute inset-0 size-full">
          <path
            d={`M0 ${H}V524C122 560 228 556 350 528S608 444 ${W} 470V${H}Z`}
            className="fill-road-far"
          />
          <path
            d={`M0 ${H}V590C167 556 304 606 456 574S669 536 ${W} 558V${H}Z`}
            className="fill-road-near"
          />
          <path d={PATH} strokeWidth="24" strokeLinecap="round" className="stroke-white" />
          <path d={PASSED} strokeWidth="24" strokeLinecap="round" className="stroke-primary" />
          <path d={PATH} strokeWidth="2" strokeDasharray="7 9" className="stroke-white/55" />
          {STOPS.map((at, i) =>
            i < HERE ? (
              <g key={at.x}>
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
              </g>
            ) : (
              <circle
                key={at.x}
                cx={at.x}
                cy={at.y}
                r={i === HERE ? 15 : 13}
                strokeWidth={i === HERE ? 4 : 3}
                className={i === HERE ? "stroke-primary fill-white" : "stroke-plan fill-white"}
              />
            ),
          )}
          <path
            d="M694 398v-50"
            strokeWidth="4"
            strokeLinecap="round"
            className="stroke-primary-strong"
          />
          <path d="M694 346l26 10-26 11z" className="fill-road-flag" />
        </svg>
        <Image
          src="/sangsangbugi.png"
          alt=""
          width={226}
          height={320}
          sizes="240px"
          className="absolute w-auto"
          style={{
            left: `${(298 / W) * 100}%`,
            top: `${(141 / H) * 100}%`,
            height: `${(330 / H) * 100}%`,
          }}
        />
      </div>
    </div>
  );
}

/**
 * 온보딩 공통 틀. 헤더는 여기에 한 번만 두고, 아래 내용만 단계마다 바뀐다. 화면 틀은 최상위 레이아웃에 있다.
 * 데스크톱에서는 로그인이 왼쪽 칸에 오고 오른쪽에 길 그림이 놓인다 (시안 8i).
 * 단계 화면은 위에 로고를 두고 가운데 1040px에 넓게 놓는다 (시안 8j).
 * 왼쪽 목록과 오른쪽 상세의 두 칸인 단계(StepLayout의 data-split)는 회색 바탕에 화면 너비를 다 쓴다 (시안 8k).
 */
export function OnboardingFrame({ children }: { children: ReactNode }) {
  const flow = usePathname().startsWith("/onboarding/flow");
  if (flow) {
    return (
      <div
        data-wide
        data-flow
        className="group/ob lg:has-[[data-split]]:bg-surface flex flex-1 flex-col lg:min-h-dvh lg:bg-white"
      >
        <div className="border-surface-2 hidden h-[72px] flex-none items-center bg-white px-12 lg:flex lg:group-has-[[data-split]]/ob:border-b">
          <Logo />
        </div>
        <div className="flex flex-1 flex-col lg:mx-auto lg:w-full lg:max-w-[1040px] lg:px-6 lg:pb-[72px] lg:group-has-[[data-split]]/ob:max-w-none lg:group-has-[[data-split]]/ob:px-12 lg:group-has-[[data-split]]/ob:pb-0">
          <OnboardingHeader />
          {children}
        </div>
      </div>
    );
  }
  return (
    <div
      data-wide
      className="group/ob flex flex-1 flex-col lg:grid lg:min-h-dvh lg:grid-cols-[minmax(0,680fr)_minmax(0,760fr)] lg:bg-white"
    >
      <div className="flex flex-1 flex-col lg:pt-9 lg:pr-10 lg:pb-10 lg:pl-[min(110px,8vw)]">
        <div className="hidden lg:flex">
          <Logo />
        </div>
        <div className="flex flex-1 flex-col lg:my-auto lg:w-full lg:max-w-[440px] lg:flex-none">
          <OnboardingHeader />
          {children}
        </div>
      </div>
      <Scene />
    </div>
  );
}
