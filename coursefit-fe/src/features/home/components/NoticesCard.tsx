"use client";

import Link from "next/link";
import { useState } from "react";
import { FilterChips } from "@/components/ui";
import { useNotices } from "@/hooks/useNotices";
import type { NoticeCategory } from "@/types/home";
import { NOTICE_CATEGORIES } from "../notices";
import { NoticeRow } from "./NoticeRow";

const SHOWN = 3;
/** 불러오는 동안 자리를 잡아 둘 줄 */
const ROWS = ["a", "b", "c"];

/** 홈: 학교 공지의 최근 글 몇 개. */
export function NoticesCard() {
  const [category, setCategory] = useState<NoticeCategory>("all");
  const { data, error } = useNotices(category);
  return (
    <section className="flex flex-col gap-2.5 rounded-[20px] bg-white px-5 pt-[18px] pb-2">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-base font-bold">학사공지</h2>
        <Link
          href="/home/notices"
          className="text-primary text-[13px] font-semibold transition-opacity duration-150 active:opacity-60"
        >
          전체 ›
        </Link>
      </div>
      <FilterChips
        label="공지 분류"
        options={NOTICE_CATEGORIES}
        value={category}
        onChange={setCategory}
        // 분류가 많아 한 줄에 다 안 들어간다. 카드 끝까지 닿게 두고 옆으로 넘긴다.
        className="-mx-5 [scrollbar-width:none] px-5 [&::-webkit-scrollbar]:hidden"
      />
      {error && !data ? (
        <p className="text-muted py-4 text-sm">공지를 불러오지 못했어요.</p>
      ) : !data ? (
        <div
          role="status"
          aria-label="불러오는 중이에요"
          className="flex animate-pulse flex-col motion-reduce:animate-none"
        >
          {ROWS.map((key) => (
            <div key={key} className="flex min-h-14 flex-col justify-center gap-1.5 py-2">
              <div className="bg-surface-2 h-4 w-4/5 rounded-md" />
              <div className="bg-surface-2 h-3 w-24 rounded-md" />
            </div>
          ))}
        </div>
      ) : data.items.length === 0 ? (
        <p className="text-muted py-4 text-sm">올라온 공지가 없어요.</p>
      ) : (
        <ul className="flex flex-col">
          {data.items.slice(0, SHOWN).map((notice) => (
            <NoticeRow key={notice.id} notice={notice} />
          ))}
        </ul>
      )}
    </section>
  );
}
