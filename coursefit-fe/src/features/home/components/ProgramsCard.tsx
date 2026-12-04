"use client";

import Link from "next/link";
import { usePrograms } from "@/hooks/usePrograms";
import { periodLabel } from "@/utils/date";
import { DeadlineBadge } from "./DeadlineBadge";
import { SaveButton } from "./SaveButton";

const SHOWN = 6;

/** 홈: 지금 신청할 수 있는 비교과를 마감이 빠른 순으로 옆으로 넘겨 본다. */
export function ProgramsCard() {
  const { data } = usePrograms("open");
  if (!data) return null;
  const { short } = data.points;
  return (
    <section className="flex flex-col gap-3 rounded-[20px] bg-white py-[18px] pl-5">
      <div className="flex items-baseline justify-between gap-3 pr-5">
        <h2 className="text-base font-bold">지금 신청할 수 있는 비교과</h2>
        <Link href="/home/programs" className="text-primary text-[13px] font-semibold">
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
        <ul className="flex [scrollbar-width:none] gap-2.5 overflow-x-auto pr-5">
          {data.items.slice(0, SHOWN).map((program) => (
            <li
              key={program.id}
              className="border-line flex w-[212px] flex-none flex-col gap-2 rounded-2xl border p-3.5"
            >
              <div className="flex items-center justify-between">
                <DeadlineBadge dDay={program.d_day} open={program.open} />
                {program.points !== null && (
                  <span className="text-primary text-[13px] font-extrabold">
                    +{program.points}P
                  </span>
                )}
              </div>
              <Link
                href={`/home/programs/${program.id}`}
                className="line-clamp-2 min-h-[42px] text-[15px] leading-[1.4] font-bold"
              >
                {program.title}
              </Link>
              <span className="text-muted truncate text-[12.5px]">{program.institution}</span>
              <span className="text-muted truncate text-[12.5px]">
                {periodLabel(program.run_start, program.run_end)}
              </span>
              <SaveButton program={program} label="로드맵에 담기" className="mt-auto" />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
