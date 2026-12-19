"use client";

import { useState } from "react";
import { BackIcon, CloseIcon } from "@/components/ui/icons";
import type { RoadmapItem, RoadmapTerm } from "@/types/roadmap";
import { cn } from "@/utils/cn";
import { credits } from "@/utils/format";
import { ActivityTab } from "./add/ActivityTab";
import { CourseTab } from "./add/CourseTab";
import { NamedTab } from "./add/NamedTab";
import { RecognitionTab, type CreditTarget } from "./add/RecognitionTab";
import { useAddItem } from "./add/useAddItem";
import { termName } from "./parts";
import { meta, pillOf } from "./YearBoard";

export type TabId = "course" | "program" | "certificate" | "activity" | "recognition";
const TABS: { id: TabId; label: string }[] = [
  { id: "course", label: "교과" },
  { id: "program", label: "비교과" },
  { id: "certificate", label: "자격증" },
  { id: "activity", label: "교외 활동" },
  { id: "recognition", label: "학점 인정" },
];

const sum = (items: RoadmapItem[]) => items.reduce((total, item) => total + (item.credits ?? 0), 0);

/** 아래쪽에 보여줄 한 줄: 이 학기에 무엇을 몇 개 담았는지. */
function summary(term: RoadmapTerm, tab: TabId): string {
  const mine = term.items.filter((item) => item.kind !== "course" && !item.missed);
  const recognized = mine.filter((item) => item.lane === "학점인정");
  const courses = mine.filter((item) => item.credits !== null && item.lane !== "학점인정");
  // 학점 인정 탭에서는 학점 인정만 센다 (시안 3f-1, 3i-1)
  if (tab === "recognition") {
    const total = recognized.length > 0 ? ` · ${credits(sum(recognized))}학점` : "";
    return `학점 인정 ${recognized.length}개 담음${total}`;
  }
  const count = (tag: string) => mine.filter((item) => item.tag === tag).length;
  const parts = [
    { label: "학점 인정", n: recognized.length },
    { label: "교과", n: courses.length },
    { label: "비교과", n: count("비교과") },
    { label: "자격증", n: count("자격증") },
    { label: "교외", n: count("교외") },
  ].filter((part) => part.n > 0);
  if (parts.length === 0) return "아직 담은 것이 없어요";
  if (parts.length === 1 && courses.length > 0) {
    return `교과 ${courses.length}개 담음 · ${credits(sum(courses))}학점`;
  }
  return `${parts.map((part) => `${part.label} ${part.n}개`).join(" · ")} 담음`;
}

/**
 * 담기를 담는 시트의 여백과 높이. 휴대폰에서는 손잡이까지 더해 화면의 92%를 채운다.
 * 데스크톱에서는 가운데 창이라 680px까지만 높인다 (BottomSheet의 large와 함께 쓴다).
 */
export const addPanelSheet =
  "flex h-[calc(92dvh-14px)] flex-col pt-1.5 lg:h-[min(680px,calc(86dvh-14px))] lg:pt-0";

/**
 * 데스크톱 담기 창의 왼쪽 칸: 이 학기에 들어 있는 것. 담거나 빼면 바로 바뀐다.
 * 줄 모양은 내 로드맵의 학기 칸과 같다 (YearBoard). 휴대폰에서는 그리지 않는다.
 */
function TermItems({ term }: { term: RoadmapTerm }) {
  const items = term.items.filter((item) => !item.missed);
  return (
    <div className="bg-surface/60 border-surface-2 hidden min-h-0 flex-col gap-[5px] overflow-y-auto overscroll-contain border-r px-3 py-4 lg:flex">
      <div className="flex min-h-7 items-center justify-between gap-2 px-1.5 pb-0.5">
        <h3 className="text-sm font-bold">{termName(term)}</h3>
        <span className="text-muted text-xs tabular-nums">{meta(term)}</span>
      </div>
      {items.length === 0 ? (
        <p className="text-muted px-1.5 pt-1 text-[13px]">아직 담은 것이 없어요</p>
      ) : (
        items.map((item, i) => {
          const pill = pillOf(item);
          return (
            <div
              key={`${item.kind}-${item.name}-${i}`}
              className="flex min-h-[34px] items-center gap-1.5 rounded-[9px] bg-white py-1.5 pr-[9px] pl-2.5"
            >
              <span className="min-w-0 flex-1 text-[13px] leading-[1.3] font-semibold">
                {item.name}
              </span>
              <span
                className={cn(
                  "max-w-[45%] flex-none truncate rounded-full px-[7px] py-[3px] text-[11px] leading-none font-bold",
                  pill.className,
                )}
              >
                {pill.text}
              </span>
            </div>
          );
        })
      )}
    </div>
  );
}

/** 담기 시트의 제목. 지난 학기에는 계획이 아니라 한 활동을 적는다. */
export const addTitle = (term: RoadmapTerm) =>
  `${termName(term)}${term.state === "done" ? " 활동 추가" : "에 담기"}`;

/** 학기에 따라 고를 수 있는 탭. */
function tabsOf(term: RoadmapTerm): typeof TABS {
  // 교과와 학점 인정은 앞으로의 학기에만 담는다. 수강 중인 학기와 지난 학기의 과목은 종정시 기록을 그대로 쓴다
  if (term.state === "planned") return TABS;
  return TABS.filter((tab) => tab.id !== "course" && tab.id !== "recognition");
}

/**
 * 3a-7 ~ 3a-10 담기 시트의 내용: 학기에 과목, 비교과, 자격증, 교외 활동, 학점 인정(3f-1, 3i-1)을 담는다.
 * 데스크톱에서는 넓은 가운데 창이 되어, 왼쪽에 이 학기에 들어 있는 것을, 오른쪽에 탭과 목록을 둔다.
 */
export function AddPanel({
  roadmapId,
  term,
  onClose,
  onBack,
  initialTab,
  onTab,
  onCredit,
}: {
  roadmapId: number;
  term: RoadmapTerm;
  onClose: () => void;
  /** 학기 상세에서 넘어왔으면 상세로 돌아간다 */
  onBack?: () => void;
  /** 처음 열 탭 (학점 고르기에서 돌아왔을 때 학점 인정 탭) */
  initialTab?: TabId;
  /** 탭을 바꿀 때 알린다. 학점 고르기에서 돌아올 때 그 탭으로 연다 */
  onTab?: (tab: TabId) => void;
  /** 학점 인정 과정이나 온라인 강좌를 골랐다 (같은 시트에서 학점 고르기로 넘어간다) */
  onCredit: (target: CreditTarget) => void;
}) {
  const actions = useAddItem(roadmapId, term);
  const past = term.state === "done";
  const tabs = tabsOf(term);
  const [tab, setTab] = useState<TabId>(initialTab ?? tabs[0].id);

  return (
    <>
      <div
        className={cn(
          "flex h-11 flex-none items-center pr-2 lg:h-16 lg:pr-4",
          onBack ? "pl-1.5 lg:pl-4" : "pl-5 lg:pl-7",
        )}
      >
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            aria-label="뒤로"
            className="flex size-11 flex-none items-center justify-center"
          >
            <BackIcon size={22} />
          </button>
        )}
        <h2 className="flex-1 text-[17px] font-extrabold tracking-[-0.02em] lg:text-xl">
          {addTitle(term)}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="닫기"
          className="text-muted flex size-11 items-center justify-center"
        >
          <CloseIcon size={20} />
        </button>
      </div>
      <div className="lg:border-surface-2 flex min-h-0 flex-1 flex-col lg:grid lg:grid-cols-[256px_minmax(0,1fr)] lg:border-t">
        <TermItems term={term} />
        <div className="flex min-h-0 flex-1 flex-col lg:pt-4">
          <div
            role="tablist"
            aria-label="담을 것의 종류"
            className="bg-surface mx-4 mt-1 flex flex-none rounded-xl p-[3px] lg:mx-5 lg:mt-0"
          >
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={t.id === tab}
                onClick={() => {
                  setTab(t.id);
                  onTab?.(t.id);
                }}
                className={cn(
                  "h-11 flex-1 rounded-[10px] whitespace-nowrap transition-colors duration-200",
                  // 탭이 다섯이면 글자를 줄여 한 줄에 둔다 (시안 3f-1)
                  tabs.length > 4 ? "text-[13px]" : "text-sm",
                  t.id === tab
                    ? "bg-white font-bold shadow-[0_1px_2px_rgba(3,46,110,0.08)]"
                    : "text-muted font-semibold",
                )}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain pb-4">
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
                      ? "개설 전 프로그램은 이름만 담아 두세요. 포인트는 이수 후 쌓여요."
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
                hint="직접 입력한 자격증은 졸업요건에 포함되지 않아요."
              />
            )}
            {tab === "activity" && <ActivityTab actions={actions} />}
            {tab === "recognition" && (
              <RecognitionTab roadmapId={roadmapId} term={term} onPick={onCredit} />
            )}
          </div>
        </div>
      </div>
      <div className="border-surface-2 flex flex-none items-center gap-3 border-t px-5 pt-3 pb-[30px] lg:px-7 lg:py-4">
        <span className="flex-1 text-sm font-semibold">{summary(term, tab)}</span>
        <button
          type="button"
          onClick={onClose}
          className="bg-primary press flex h-[52px] items-center rounded-[14px] px-7 text-[15.5px] font-bold text-white"
        >
          완료
        </button>
      </div>
    </>
  );
}
