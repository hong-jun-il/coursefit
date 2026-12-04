"use client";

import { useState, type FormEvent } from "react";
import { SubHeader } from "@/components/layout/SubHeader";
import { FilterChips } from "@/components/ui";
import { useNotices } from "@/hooks/useNotices";
import { useRequireStudent } from "@/hooks/useRequireStudent";
import { errorMessage } from "@/lib/api";
import type { NoticeCategory } from "@/types/home";
import { NoticeRow } from "./components/NoticeRow";
import { NOTICE_CATEGORIES } from "./notices";

/** 6g 학사공지 전체: 분류와 제목 검색으로 학교 공지를 찾는다. */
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
    <div className="flex flex-1 flex-col">
      <SubHeader title="학사공지" backHref="/home" />
      <form onSubmit={search} role="search" className="mx-5 mt-1.5">
        <input
          type="search"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="공지 제목 검색"
          aria-label="공지 제목 검색"
          maxLength={50}
          enterKeyHint="search"
          className="bg-surface placeholder:text-muted focus:border-primary h-12 w-full rounded-[14px] border-2 border-transparent px-4 text-[15px] transition-colors duration-200 outline-none focus:bg-white"
        />
      </form>
      <FilterChips
        label="공지 분류"
        options={NOTICE_CATEGORIES}
        value={category}
        onChange={setCategory}
        wrap
        className="px-5 pt-3.5"
      />
      <div className="px-5 pt-2" aria-busy={isPlaceholderData}>
        {error && !data ? (
          <p role="alert" className="text-muted py-6 text-sm">
            {errorMessage(error)}
          </p>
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
      <p className="text-muted mt-auto px-5 pt-4 pb-7 text-[12.5px] leading-normal">
        공지를 누르면 학교 홈페이지의 원문이 새 창으로 열려요.
      </p>
    </div>
  );
}
