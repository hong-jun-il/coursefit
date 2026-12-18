"use client";

import Link from "next/link";
import { Chevron } from "@/components/ui";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { cn } from "@/utils/cn";
import { ACADEMIC_SYSTEMS, type AcademicSystem } from "../systems";

/** 2i-1 홈: 학사제도 목록. 줄을 누르면 그 제도의 설명 시트가 열린다. */
export function SystemsCard({ onOpen }: { onOpen: (system: AcademicSystem) => void }) {
  return (
    // 데스크톱에서는 제목과 제도 이름을 한 줄에 놓고 가는 세로선으로 나눈다 (시안 8a)
    <section className="flex flex-col gap-1 rounded-[20px] bg-white px-5 pt-[18px] pb-1.5 lg:flex-row lg:items-center lg:gap-0 lg:px-6 lg:py-2.5">
      <h2 className="pb-1 text-base font-bold lg:flex-none lg:pr-5 lg:pb-0 lg:text-[15.5px] lg:font-extrabold">
        학사제도
      </h2>
      <ul className="flex flex-col gap-1 lg:min-w-0 lg:flex-1 lg:flex-row lg:flex-wrap lg:gap-0">
        {ACADEMIC_SYSTEMS.map((system, i) => (
          <li
            key={system.id}
            className="lg:before:bg-line relative lg:before:absolute lg:before:top-1/2 lg:before:left-0 lg:before:h-3.5 lg:before:w-px lg:before:-translate-y-1/2"
          >
            <button
              type="button"
              onClick={() => onOpen(system)}
              // 구분선은 줄 높이(52px) 안에 넣는다
              className={cn(
                "border-surface-2 lg:text-body lg:hover:text-ink flex min-h-[52px] w-full items-center gap-2.5 text-left transition-[opacity,color] duration-200 active:opacity-60 lg:min-h-9 lg:w-auto lg:border-t-0 lg:px-5 lg:whitespace-nowrap",
                i > 0 && "border-t",
              )}
            >
              <span className="flex-1 text-[15px] font-semibold lg:text-[14.5px]">
                {system.name}
              </span>
              <Chevron size={16} className="text-hint flex-none -rotate-90 lg:hidden" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** 2i-2 제도 설명 시트: 이름과 설명, 그리고 로드맵으로 가는 버튼. */
export function SystemSheet({ system, onClose }: { system: AcademicSystem; onClose: () => void }) {
  return (
    <BottomSheet
      label={system.name}
      onClose={onClose}
      className="flex flex-col px-5 pt-[17px] pb-[30px]"
    >
      <h2 className="text-[19px] font-extrabold tracking-[-0.02em]">{system.name}</h2>
      <div className="text-body mt-3 flex flex-col gap-2 text-[15px] leading-[1.6] break-keep">
        {system.text.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </div>
      {system.action && (
        <Link
          href="/roadmap"
          onClick={onClose}
          className="bg-primary press mt-5 flex h-14 items-center justify-center rounded-2xl text-base font-bold text-white"
        >
          {system.action}
        </Link>
      )}
    </BottomSheet>
  );
}
