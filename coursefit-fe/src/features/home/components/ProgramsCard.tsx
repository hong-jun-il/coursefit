"use client";

import Link from "next/link";
import { usePrograms } from "@/hooks/usePrograms";
import { cn } from "@/utils/cn";
import { periodLabel } from "@/utils/date";
import { DeadlineBadge } from "./DeadlineBadge";
import { SaveButton } from "./SaveButton";

const SHOWN = 6;
/** 데스크톱의 세로 목록에 보일 수 */
const SHOWN_WIDE = 3;

/** 데스크톱 목록의 마감 표시: 네모 안에 "D-2", 오늘이면 "오늘 마감". */
function DeadlineSquare({ dDay, open }: { dDay: number | null; open: boolean }) {
  const today = open && dDay === 0;
  return (
    <span
      className={cn(
        "flex size-[52px] flex-none items-center justify-center rounded-[14px] text-center text-[13px] leading-[1.15] font-extrabold",
        today
          ? "bg-danger text-white"
          : open
            ? "bg-primary-soft text-primary-strong"
            : "bg-surface text-muted",
      )}
    >
      {!open ? (
        "마감"
      ) : dDay === null ? (
        <>
          신청
          <br />중
        </>
      ) : today ? (
        <>
          오늘
          <br />
          마감
        </>
      ) : (
        `D-${dDay}`
      )}
    </span>
  );
}

/**
 * 홈: 지금 신청할 수 있는 비교과를 마감이 빠른 순으로 보여준다.
 * 휴대폰에서는 옆으로 넘겨 보는 카드, 데스크톱(wide)에서는 세로 목록이다 (시안 8a).
 */
export function ProgramsCard({ wide = false }: { wide?: boolean }) {
  const { data } = usePrograms("open");
  if (!data) {
    // 불러오는 동안에도 카드의 자리를 잡아 둔다. 나중에 불쑥 생기면 아래쪽이 밀린다.
    return (
      <section
        role="status"
        aria-label="불러오는 중이에요"
        className="flex animate-pulse flex-col gap-3 rounded-[20px] bg-white py-[18px] pl-5 motion-reduce:animate-none lg:px-6 lg:py-[22px]"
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
    <section className="flex flex-col gap-3 rounded-[20px] bg-white py-[18px] pl-5 lg:gap-0 lg:px-6 lg:pt-[22px] lg:pb-2.5">
      <div className="flex items-baseline justify-between gap-3 pr-5 lg:pr-0">
        <h2 className="text-base font-bold lg:text-[17px] lg:font-extrabold lg:tracking-[-0.02em]">
          모집 중인 비교과
        </h2>
        <Link
          href="/home/programs"
          className="text-primary lg:text-primary-strong relative text-[13px] font-semibold transition-opacity duration-150 after:absolute after:-inset-x-3 after:-inset-y-3.5 active:opacity-60 lg:text-[13.5px] lg:font-bold"
        >
          전체 ›
        </Link>
      </div>
      <p className="text-muted pr-5 text-[13px] lg:pt-[3px] lg:pr-0 lg:pb-1.5 lg:text-[13.5px] lg:font-medium">
        {short > 0 ? (
          <>
            졸업까지 <b className="text-ink">{short}P</b> 더 필요해요.
          </>
        ) : (
          "비교과 포인트를 모두 채웠어요."
        )}
      </p>
      {data.items.length === 0 ? (
        <p className="text-muted pr-5 text-sm lg:py-3">지금 신청할 수 있는 프로그램이 없어요.</p>
      ) : wide ? (
        <ul className="flex flex-col">
          {data.items.slice(0, SHOWN_WIDE).map((program) => (
            <li
              key={program.id}
              className="relative flex items-center gap-3.5 py-[13px] transition-opacity duration-150 has-[a:active]:opacity-60"
            >
              <DeadlineSquare dDay={program.d_day} open={program.open} />
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                {/* after로 링크를 줄 전체에 펼친다. 담기 버튼만 그 위에 올라온다. */}
                <Link
                  href={`/home/programs/${program.id}`}
                  className="truncate text-[15px] font-bold outline-none after:absolute after:inset-0 after:rounded-xl"
                >
                  {program.title}
                </Link>
                <span className="flex min-w-0 gap-1.5 text-[13px]">
                  {program.points !== null && (
                    <span className="text-primary-strong flex-none font-extrabold">
                      +{program.points}P
                    </span>
                  )}
                  <span className="text-hint truncate font-medium">
                    {periodLabel(program.run_start, program.run_end)}
                  </span>
                </span>
              </div>
              <SaveButton program={program} label="담기" className="relative h-10 px-4" />
            </li>
          ))}
        </ul>
      ) : (
        <ul className="flex [scrollbar-width:none] gap-2.5 overflow-x-auto pr-5">
          {data.items.slice(0, SHOWN).map((program) => (
            <li
              key={program.id}
              className="border-line has-[a:focus-visible]:border-primary relative flex w-[212px] flex-none flex-col gap-2 rounded-2xl border bg-white p-3.5 transition-[scale] duration-150 has-[a:active]:scale-[0.98]"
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
