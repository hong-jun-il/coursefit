"use client";

import Link from "next/link";
import { useState } from "react";
import { FilterChips } from "@/components/ui";
import { LoadError } from "@/components/ui/LoadError";
import { useNotices } from "@/hooks/useNotices";
import type { NoticeCategory } from "@/types/home";
import { NOTICE_CATEGORIES } from "../notices";
import { NoticeRow } from "./NoticeRow";

const SHOWN = 3;
/** 데스크톱에서는 카드가 길어서 더 보여준다 (시안 8a) */
const SHOWN_WIDE = 8;
/** 불러오는 동안 자리를 잡아 둘 줄 */
const ROWS = ["a", "b", "c"];

/** 홈: 학교 공지의 최근 글 몇 개. */
export function NoticesCard({ wide = false }: { wide?: boolean }) {
  const [category, setCategory] = useState<NoticeCategory>("all");
  const { data, error } = useNotices(category);
  return (
    <section className="flex flex-col gap-2.5 rounded-[20px] bg-white px-5 pt-[18px] pb-2 lg:px-6 lg:pt-[22px] lg:pb-2.5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-base font-bold lg:text-[17px] lg:font-extrabold lg:tracking-[-0.02em]">
          공지사항
        </h2>
        <Link
          href="/home/notices"
          className="text-primary lg:text-primary-strong relative text-[13px] font-semibold transition-opacity duration-150 after:absolute after:-inset-x-3 after:-inset-y-3.5 active:opacity-60 lg:text-[13.5px] lg:font-bold"
        >
          전체 ›
        </Link>
      </div>
      <FilterChips
        label="공지 분류"
        options={NOTICE_CATEGORIES}
        value={category}
        onChange={setCategory}
        // 분류가 많아 한 줄에 다 안 들어간다. 휴대폰에서는 카드 끝까지 닿게 두고 옆으로 넘긴다.
        // 데스크톱에서는 카드의 여백 안에 두고, 오른쪽 끝을 흐리게 해서 더 있음을 알린다.
        className="-mx-5 [scrollbar-width:none] px-5 lg:mx-0 lg:[mask-image:linear-gradient(to_right,black_calc(100%-32px),transparent)] lg:pr-8 lg:pl-0 [&::-webkit-scrollbar]:hidden lg:[&>button]:h-7 lg:[&>button]:rounded-lg lg:[&>button]:px-2.5 lg:[&>button]:text-[12.5px]"
      />
      {error && !data ? (
        <div className="pt-1 pb-3">
          <LoadError error={error} />
        </div>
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
          {data.items.slice(0, wide ? SHOWN_WIDE : SHOWN).map((notice) => (
            <NoticeRow key={notice.id} notice={notice} tall={wide} />
          ))}
        </ul>
      )}
    </section>
  );
}
