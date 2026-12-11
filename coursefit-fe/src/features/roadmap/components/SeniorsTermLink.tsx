"use client";

import Link from "next/link";
import { useSeniorsTabStore } from "@/stores/seniorsTabStore";
import { cn } from "@/utils/cn";

/** "선배들이 이 학기에 들은 과목 보기": 선배 로드맵의 이번 학기 탭을 그 학기로 연다. */
export function SeniorsTermLink({
  term,
  className,
}: {
  term: { year: number; term: number };
  className?: string;
}) {
  const setTab = useSeniorsTabStore((state) => state.setTab);
  const setTerm = useSeniorsTabStore((state) => state.setTerm);
  return (
    <Link
      href="/roadmap/seniors"
      onClick={() => {
        setTab("now");
        setTerm({ year: term.year, term: term.term });
      }}
      className={cn(
        "text-primary-strong flex w-full flex-none items-center gap-2.5 text-left font-bold transition-opacity duration-150 active:opacity-60",
        className,
      )}
    >
      <span className="flex-1">선배들이 이 학기에 들은 과목 보기</span>
      <span aria-hidden="true" className="text-lg">
        ›
      </span>
    </Link>
  );
}
