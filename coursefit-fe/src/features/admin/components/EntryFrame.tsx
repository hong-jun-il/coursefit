import Image from "next/image";
import type { ReactNode } from "react";
import { AdminLogo } from "./AdminLogo";

// 그림은 720×800 기준이다 (시안 A0). 길은 졸업 깃발까지 이어지고, 지나온 만큼 진하다
const ROAD =
  "M70 640.9C106.7 606.3 143.3 580.4 180 566.1C216.7 551.8 253.3 554.2 290 560.3C326.7 566.4 363.3 577.1 400 575.1C436.7 573.1 473.3 558.7 510 531.2C546.7 503.7 583.3 468 620 437.4";
const PASSED =
  "M70 640.9C101.2 611.5 132.3 588.7 163.5 573.1C194.7 557.5 225.8 553.2 257 555.8C288.8 558.4 320.5 568 352.3 572.3C383.5 576.5 414.6 577.2 445.8 566.2";
/** 별 28개. 자리와 크기, 밝기를 번갈아 바꿔 고르게 흩어 놓는다 */
const STARS = Array.from({ length: 28 }, (_, i) => ({
  x: (31 + i * 97) % 720,
  y: (23 + i * 61) % 390,
  r: [1, 1.6, 2.2][i % 3],
  opacity: [0.35, 0.5, 0.65, 0.8][i % 4],
}));

/** 밤길과 상상부기. 꾸밈이라 읽어 주지 않는다. */
function NightScene() {
  return (
    <div
      aria-hidden="true"
      className="from-night-top to-night-sky sticky top-0 hidden h-dvh overflow-hidden bg-linear-to-b lg:block"
    >
      {/* 창의 모양이 달라도 그림이 빈틈없이 덮이게, 너비와 높이 가운데 모자란 쪽에 맞춰 키운다 */}
      <div className="absolute bottom-0 left-1/2 aspect-[9/10] w-[max(100%,90dvh)] -translate-x-1/2">
        <svg viewBox="0 0 720 800" fill="none" className="absolute inset-0 size-full">
          {STARS.map((star) => (
            <circle
              key={star.x}
              cx={star.x}
              cy={star.y}
              r={star.r}
              opacity={star.opacity}
              className="fill-white"
            />
          ))}
          <path d="M592 78A42 42 0 1 1 550 136A36 36 0 0 0 592 78Z" className="fill-night-moon" />
          <path
            d="M0 800V590C158 670 302 630 432 550S634 470 720 520V800Z"
            className="fill-night-far"
          />
          <path
            d="M0 800V714C173 650 331 760 475 690S648 630 720 660V800Z"
            className="fill-night-near"
          />
          <path d={ROAD} strokeWidth="26" strokeLinecap="round" className="stroke-night-road" />
          <path d={PASSED} strokeWidth="26" strokeLinecap="round" className="stroke-night-passed" />
          <path d={ROAD} strokeWidth="2.5" strokeDasharray="8 10" className="stroke-white/75" />
          <path d="M620 433v-56" strokeWidth="4" strokeLinecap="round" className="stroke-white" />
          <path d="M620 375l30 11.5-30 12z" className="fill-road-flag" />
        </svg>
        <Image
          src="/sangsangbugi.png"
          alt=""
          width={177}
          height={250}
          priority
          className="absolute top-[38%] left-[50.3%] h-[31.25%] w-auto drop-shadow-[0_0_22px_rgba(160,195,255,0.45)]"
        />
      </div>
    </div>
  );
}

/** 로그인하기 전 화면의 틀: 왼쪽에 폼, 오른쪽에 밤길 그림 (시안 A0). */
export function EntryFrame({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="grid flex-1 bg-white lg:min-h-dvh lg:grid-cols-[minmax(480px,560fr)_minmax(0,720fr)]">
      <div className="flex min-h-dvh flex-col px-6 py-8 lg:py-10">
        <div className="mx-auto flex w-full max-w-[380px] flex-1 flex-col">
          <AdminLogo size={30} badge />
          <div className="my-auto flex flex-col gap-7 py-10">
            <h1 className="text-[34px] leading-[1.25] font-extrabold tracking-[-0.04em] break-keep">
              {title}
            </h1>
            {children}
          </div>
        </div>
      </div>
      <NightScene />
    </div>
  );
}
