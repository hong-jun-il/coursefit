"use client";

import Link from "next/link";
import { lift } from "@/components/ui";
import { usePrograms } from "@/hooks/usePrograms";
import { cn } from "@/utils/cn";
import { periodLabel } from "@/utils/date";
import { DeadlineBadge } from "./DeadlineBadge";
import { SaveButton } from "./SaveButton";

const SHOWN = 6;

/** 홈: 지금 신청할 수 있는 비교과를 마감이 빠른 순으로 옆으로 넘겨 본다. */
export function ProgramsCard() {
  const { data } = usePrograms("open");
  if (!data) {
    // 불러오는 동안에도 카드의 자리를 잡아 둔다. 나중에 불쑥 생기면 아래쪽이 밀린다.
    return (
      <section
        role="status"
        aria-label="불러오는 중이에요"
        className="flex animate-pulse flex-col gap-3 rounded-[20px] bg-white py-[18px] pl-5 motion-reduce:animate-none"
      >
        <div className="bg-surface-2 h-6 w-48 rounded-md" />
        <div className="bg-surface-2 h-4 w-40 rounded-md" />
        <div className="flex gap-2.5 overflow-hidden">
          <div className="bg-surface-2 h-[190px] w-[212px] flex-none rounded-2xl" />
          <div className="bg-surface-2 h-[190px] w-[212px] flex-none rounded-2xl" />
        </div>
      </section>
    );
  }
  const { short } = data.points;
  return (
    <section className="flex flex-col gap-3 rounded-[20px] bg-white py-[18px] pl-5">
      <div className="flex items-baseline justify-between gap-3 pr-5">
        <h2 className="text-base font-bold">지금 신청할 수 있는 비교과</h2>
        <Link
          href="/home/programs"
          className="text-primary text-[13px] font-semibold transition-opacity duration-150 active:opacity-60"
        >
          전체 ›
        </Link>
      </div>
      <p className="text-muted pr-5 text-[13px]">
        {short > 0 ? (
          <>
            비교과 포인트가 <b className="text-ink">{short}P</b> 남았어요.
          </>
        ) : (
          "비교과 포인트를 모두 채웠어요."
        )}
      </p>
      {data.items.length === 0 ? (
        <p className="text-muted pr-5 text-sm">지금 신청할 수 있는 프로그램이 없어요.</p>
      ) : (
        // 옆으로 넘기는 영역은 사방이 잘린다. 카드가 떠오를 자리와 그림자가 잘리지 않게 여백을 둔다.
        <ul className="-my-3 -ml-5 flex [scrollbar-width:none] gap-2.5 overflow-x-auto py-3 pr-5 pl-5">
          {data.items.slice(0, SHOWN).map((program) => (
            <li
              key={program.id}
              className={cn(
                "border-line hover:border-line-strong has-[a:focus-visible]:border-primary relative flex w-[212px] flex-none flex-col gap-2 rounded-2xl border bg-white p-3.5 has-[a:active]:scale-[0.98]",
                lift,
              )}
            >
              <div className="flex items-center justify-between">
                <DeadlineBadge dDay={program.d_day} open={program.open} />
                {program.points !== null && (
                  <span className="text-primary text-[13px] font-extrabold">
                    +{program.points}P
                  </span>
                )}
              </div>
              {/* after로 링크를 카드 전체에 펼친다. 담기 버튼만 그 위에 올라온다. */}
              <Link
                href={`/home/programs/${program.id}`}
                className="line-clamp-2 min-h-[42px] text-[15px] leading-[1.4] font-bold outline-none after:absolute after:inset-0 after:rounded-2xl"
              >
                {program.title}
              </Link>
              <span className="text-muted truncate text-[12.5px]">{program.institution}</span>
              <span className="text-muted truncate text-[12.5px]">
                {periodLabel(program.run_start, program.run_end)}
              </span>
              <SaveButton program={program} label="로드맵에 담기" className="relative mt-auto" />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
