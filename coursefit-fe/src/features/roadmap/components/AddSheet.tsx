"use client";

import { motion } from "motion/react";
import { useState } from "react";
import { useSheet } from "@/hooks/useSheet";
import type { RoadmapItem, RoadmapTerm } from "@/types/roadmap";
import { cn } from "@/utils/cn";
import { credits } from "@/utils/format";
import { ActivityTab } from "./add/ActivityTab";
import { CourseTab } from "./add/CourseTab";
import { NamedTab } from "./add/NamedTab";
import { useAddItem } from "./add/useAddItem";

type TabId = "course" | "program" | "certificate" | "activity";
const TABS: { id: TabId; label: string }[] = [
  { id: "course", label: "교과" },
  { id: "program", label: "비교과" },
  { id: "certificate", label: "자격증" },
  { id: "activity", label: "교외 활동" },
];

/** 아래쪽에 보여줄 한 줄: 이 학기에 무엇을 몇 개 담았는지. */
function summary(items: RoadmapItem[]): string {
  const mine = items.filter((item) => item.kind !== "course");
  const courses = mine.filter((item) => item.credits !== null);
  const count = (tag: string) => mine.filter((item) => item.tag === tag).length;
  const parts = [
    { label: "교과", n: courses.length },
    { label: "비교과", n: count("비교과") },
    { label: "자격증", n: count("자격증") },
    { label: "교외", n: count("교외") },
  ].filter((part) => part.n > 0);
  if (parts.length === 0) return "아직 담은 것이 없어요";
  if (parts.length === 1 && courses.length > 0) {
    const total = courses.reduce((sum, item) => sum + (item.credits ?? 0), 0);
    return `교과 ${courses.length}개 담음 · ${credits(total)}학점`;
  }
  return `${parts.map((part) => `${part.label} ${part.n}개`).join(" · ")} 담음`;
}

/** 3a-5 ~ 3a-8 담기 시트: 학기에 과목, 비교과, 자격증, 교외 활동을 담는다. */
export function AddSheet({
  term,
  onClose,
  upcoming = false,
}: {
  term: RoadmapTerm;
  onClose: () => void;
  /** 앞으로의 학기 가운데 가장 가까운 학기다. 안내에서 "다음 학기"라고 부른다 */
  upcoming?: boolean;
}) {
  const sheet = useSheet(onClose);
  const actions = useAddItem(term);
  // 수강 중인 학기에는 과목을 더 담을 수 없어서 교과 탭을 두지 않는다
  const tabs = term.state === "current" ? TABS.filter((tab) => tab.id !== "course") : TABS;
  const [tab, setTab] = useState<TabId>(tabs[0].id);
  const title = `${term.year}학년 ${term.term}학기에 담기`;

  return (
    <div className="fixed inset-0 z-30 flex items-end justify-center">
      <motion.button
        type="button"
        aria-label="닫기"
        onClick={onClose}
        className="bg-ink/50 absolute inset-0"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
      />
      <motion.div
        ref={sheet}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className="relative flex h-[92dvh] w-full max-w-[430px] flex-col rounded-t-[20px] bg-white outline-none"
        initial={{ y: "100%" }}
        animate={{ y: 0 }}
        exit={{ y: "100%" }}
        transition={{ duration: 0.25, ease: "easeOut" }}
      >
        <div aria-hidden="true" className="flex h-5 flex-none items-center justify-center">
          <span className="bg-line-strong h-[5px] w-10 rounded-full" />
        </div>
        <div className="flex h-11 flex-none items-center justify-between pr-2 pl-5">
          <h2 className="text-[17px] font-extrabold tracking-[-0.02em]">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="text-muted flex size-11 items-center justify-center text-xl"
          >
            ✕
          </button>
        </div>
        <div
          role="tablist"
          aria-label="담을 것의 종류"
          className="bg-surface mx-4 mt-1 flex flex-none rounded-xl p-[3px]"
        >
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={t.id === tab}
              onClick={() => setTab(t.id)}
              className={cn(
                "h-11 flex-1 rounded-[10px] text-sm transition-colors duration-200",
                t.id === tab
                  ? "bg-white font-bold shadow-[0_1px_2px_rgba(3,46,110,0.08)]"
                  : "text-muted font-semibold",
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto pb-4">
          {tab === "course" && <CourseTab term={term} actions={actions} />}
          {tab === "program" && (
            <NamedTab
              key="program"
              term={term}
              actions={actions}
              tab="program"
              lane="비교과"
              searchLabel="프로그램 이름 검색"
              resultsTitle="찾은 프로그램"
              hint={
                term.state === "planned"
                  ? `${upcoming ? "다음" : "이"} 학기 프로그램은 아직 올라오지 않았어요. 하고 싶은 활동은 이름으로 담아 두세요. 포인트는 실제로 이수한 뒤에 쌓여요.`
                  : "직접 입력한 항목은 내 로드맵에만 보이고, 비교과 포인트는 실제로 이수한 뒤에 반영돼요."
              }
            />
          )}
          {tab === "certificate" && (
            <NamedTab
              key="certificate"
              term={term}
              actions={actions}
              tab="certificate"
              lane="자격증"
              searchLabel="자격증 이름 검색"
              resultsTitle="목록에서 찾은 자격증"
              hint="직접 입력한 항목은 내 로드맵에만 보이고, 졸업요건 계산에는 들어가지 않아요."
            />
          )}
          {tab === "activity" && <ActivityTab actions={actions} />}
        </div>
        {actions.error && (
          <p
            role="alert"
            className="text-danger-strong flex-none px-5 pb-2 text-[13px] font-semibold"
          >
            {actions.error}
          </p>
        )}
        <div className="border-surface-2 flex flex-none items-center gap-3 border-t px-5 pt-3 pb-[30px]">
          <span className="flex-1 text-sm font-semibold">{summary(term.items)}</span>
          <button
            type="button"
            onClick={onClose}
            className="bg-primary flex h-[52px] items-center rounded-[14px] px-7 text-[15.5px] font-bold text-white transition-opacity active:opacity-80"
          >
            완료
          </button>
        </div>
      </motion.div>
    </div>
  );
}
