"use client";

import { useState } from "react";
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

/** 담기를 담는 시트의 여백과 높이. 손잡이까지 더해 화면의 92%를 채운다. */
export const addPanelSheet = "flex h-[calc(92dvh-14px)] flex-col pt-1.5";

/** 담기 시트의 제목. 지난 학기에는 계획이 아니라 한 활동을 적는다. */
export const addTitle = (term: RoadmapTerm) =>
  `${term.year}학년 ${term.term}학기${term.state === "done" ? " 활동 추가" : "에 담기"}`;

/** 3a-7 ~ 3a-10 담기 시트의 내용: 학기에 과목, 비교과, 자격증, 교외 활동을 담는다. */
export function AddPanel({
  roadmapId,
  term,
  onClose,
  onBack,
  upcoming = false,
}: {
  roadmapId: number;
  term: RoadmapTerm;
  onClose: () => void;
  /** 학기 상세에서 넘어왔으면 상세로 돌아간다 */
  onBack?: () => void;
  /** 앞으로의 학기 가운데 가장 가까운 학기다. 안내에서 "다음 학기"라고 부른다 */
  upcoming?: boolean;
}) {
  const actions = useAddItem(roadmapId, term);
  const past = term.state === "done";
  // 수강 중인 학기와 지난 학기의 과목은 종정시 기록을 그대로 써서 교과 탭을 두지 않는다
  const tabs = term.state === "planned" ? TABS : TABS.filter((tab) => tab.id !== "course");
  const [tab, setTab] = useState<TabId>(tabs[0].id);

  return (
    <>
      <div className={cn("flex h-11 flex-none items-center pr-2", onBack ? "pl-1.5" : "pl-5")}>
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            aria-label="뒤로"
            className="flex size-11 flex-none items-center justify-center text-[22px] font-medium"
          >
            ‹
          </button>
        )}
        <h2 className="flex-1 text-[17px] font-extrabold tracking-[-0.02em]">{addTitle(term)}</h2>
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
        {tab === "course" && <CourseTab roadmapId={roadmapId} term={term} actions={actions} />}
        {tab === "program" && (
          <NamedTab
            key="program"
            roadmapId={roadmapId}
            term={term}
            actions={actions}
            tab="program"
            lane="비교과"
            searchLabel="프로그램 이름 검색"
            resultsTitle="찾은 프로그램"
            hint={
              past
                ? "지난 학기에 한 비교과를 이름으로 적어 두세요. 포인트는 종정시에 쌓인 것만 반영돼요."
                : term.state === "planned"
                  ? `${upcoming ? "다음" : "이"} 학기 프로그램은 아직 올라오지 않았어요. 하고 싶은 활동은 이름으로 담아 두세요. 포인트는 실제로 이수한 뒤에 쌓여요.`
                  : "직접 입력한 항목은 내 로드맵에만 보이고, 비교과 포인트는 실제로 이수한 뒤에 반영돼요."
            }
          />
        )}
        {tab === "certificate" && (
          <NamedTab
            key="certificate"
            roadmapId={roadmapId}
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
    </>
  );
}
