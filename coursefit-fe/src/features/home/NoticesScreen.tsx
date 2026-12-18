"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { SubHeader } from "@/components/layout/SubHeader";
import { FilterChips } from "@/components/ui";
import { BackIcon } from "@/components/ui/icons";
import { LoadError } from "@/components/ui/LoadError";
import { useNotices } from "@/hooks/useNotices";
import { useRequireStudent } from "@/hooks/useRequireStudent";
import type { NoticeCategory } from "@/types/home";
import { cn } from "@/utils/cn";
import { NoticeRow } from "./components/NoticeRow";
import { NOTICE_CATEGORIES } from "./notices";

/** 6g 공지사항 전체: 분류와 제목 검색으로 학교 공지를 찾는다. */
export function NoticesScreen() {
  const studentId = useRequireStudent();
  const [category, setCategory] = useState<NoticeCategory>("all");
  const [draft, setDraft] = useState("");
  const [query, setQuery] = useState("");
  const { data, error, isPlaceholderData } = useNotices(category, query, Boolean(studentId));

  const search = (event: FormEvent) => {
    event.preventDefault();
    setQuery(draft.trim());
  };

  return (
    // 데스크톱에서는 본문 전체를 쓴다: 제목 옆에 검색, 그 아래에 분류와 흰 카드의 목록
    <div data-wide className="flex flex-1 flex-col lg:gap-[18px] lg:px-7 lg:pt-6 lg:pb-7">
      <div className="contents lg:hidden">
        <SubHeader title="공지사항" backHref="/home" />
      </div>
      <Link
        href="/home"
        className="-mb-1 hidden items-center gap-1.5 self-start text-sm font-bold transition-opacity duration-150 hover:opacity-70 lg:flex"
      >
        <BackIcon size={18} />홈
      </Link>
      <div className="contents lg:flex lg:items-center lg:justify-between lg:gap-4">
        <h1 className="hidden text-[26px] font-extrabold tracking-[-0.03em] lg:block">공지사항</h1>
        <form onSubmit={search} role="search" className="mx-5 mt-1.5 lg:m-0 lg:w-[360px]">
          <input
            type="search"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="공지 제목 검색"
            aria-label="공지 제목 검색"
            maxLength={50}
            enterKeyHint="search"
            className="bg-surface placeholder:text-muted focus:border-primary h-12 w-full rounded-[14px] border-2 border-transparent px-4 text-base transition-colors duration-200 outline-none focus:bg-white lg:h-11 lg:rounded-xl lg:bg-white"
          />
        </form>
      </div>
      <FilterChips
        label="공지 분류"
        options={NOTICE_CATEGORIES}
        value={category}
        onChange={setCategory}
        wrap
        className="px-5 pt-3.5 lg:gap-2 lg:p-0 lg:[&>button]:h-[38px] lg:[&>button]:px-3.5 lg:[&>button]:text-sm lg:[&>button[aria-pressed=false]]:bg-white"
      />
      <div
        className={cn(
          "px-5 pt-2 transition-opacity duration-200 lg:rounded-[20px] lg:bg-white lg:px-6 lg:py-2",
          isPlaceholderData && "opacity-50",
        )}
        aria-busy={isPlaceholderData}
      >
        {error && !data ? (
          <div className="py-6">
            <LoadError error={error} />
          </div>
        ) : !data ? (
          <p className="text-muted py-6 text-sm">불러오는 중이에요.</p>
        ) : data.items.length === 0 ? (
          <p className="text-muted py-6 text-sm">
            {query ? `"${query}"이 들어간 공지가 없어요.` : "올라온 공지가 없어요."}
          </p>
        ) : (
          <ul className="flex flex-col">
            {data.items.map((notice) => (
              <NoticeRow key={notice.id} notice={notice} tall />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
