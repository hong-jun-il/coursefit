"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui";
import { PopMenu } from "@/components/ui/PopMenu";
import { useSaveProgram } from "@/hooks/usePrograms";
import { errorMessage } from "@/lib/api";
import { queryKeys } from "@/lib/queryKeys";
import type { RoadmapItem, RoadmapTerm } from "@/types/roadmap";
import { cn } from "@/utils/cn";
import { credits } from "@/utils/format";
import { roadmapApi } from "../api";
import { RecordTag, termName } from "./parts";
import { MajorText } from "./MajorBadge";
import { RetakeBadge } from "./RetakeBadge";
import { SeniorsTermLink } from "./SeniorsTermLink";

const BADGE = {
  done: { text: "이수", className: "bg-surface-2 text-muted" },
  current: { text: "수강 중", className: "bg-progress-soft text-progress-deep" },
  planned: { text: "계획", className: "bg-primary-soft text-primary-strong" },
} as const;

/** 3a-5 · 3a-6 학기 상세 시트의 내용: 앞으로의 학기는 계획에 담거나 빼고, 지난 학기에는 한 활동을 적는다. */
export function TermDetail({
  roadmapId,
  term,
  onClose,
  onAdd,
}: {
  roadmapId: number;
  term: RoadmapTerm;
  onClose: () => void;
  /** 담기로 넘어간다 */
  onAdd: () => void;
}) {
  const client = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const editable = term.state !== "done";
  const courses = term.items.filter((item) => item.credits !== null);
  const taken = courses.filter((item) => !item.missed);

  const activities = term.items.filter((item) => item.credits === null);

  const settle = {
    onSuccess: () => {
      setError(null);
      client.invalidateQueries({ queryKey: queryKeys.home });
      // 무엇을 뺄지 목록의 차례로 알리므로, 새 목록을 받을 때까지 다시 누르지 못하게 한다
      return client.invalidateQueries({ queryKey: queryKeys.roadmap });
    },
    onError: (e: unknown) => setError(errorMessage(e)),
  };
  const removePlan = useMutation({ mutationFn: roadmapApi.removeItem, ...settle });
  const removePast = useMutation({ mutationFn: roadmapApi.removePast, ...settle });
  const saveProgram = useSaveProgram();

  const remove = (item: RoadmapItem) => {
    if (item.kind === "program" && item.program_id !== undefined) {
      saveProgram.mutate({ id: item.program_id, saved: false });
    } else if (item.kind === "record" && item.record_index !== undefined) {
      removePast.mutate({ index: item.record_index, name: item.name });
    } else if (item.plan_index !== undefined) {
      removePlan.mutate({
        roadmap_id: roadmapId,
        year: term.year,
        term: term.term,
        index: item.plan_index,
        name: item.name,
      });
    }
  };

  const badge = BADGE[term.state];
  return (
    <>
      <div className="flex items-end justify-between gap-2.5 pt-4 pb-3">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <h2 className="text-[22px] font-extrabold tracking-[-0.03em]">{termName(term)}</h2>
            <span
              className={cn(
                "rounded-md px-[7px] py-[3px] text-[11.5px] font-bold",
                badge.className,
              )}
            >
              {badge.text}
            </span>
          </div>
          <p className="text-muted text-[13.5px]">
            {term.state === "planned"
              ? `${credits(term.credits)}학점 담음 · 최대 ${term.max_credits}학점`
              : `${taken.length}과목 · ${credits(term.credits)}학점`}
          </p>
        </div>
        {term.gpa !== null && (
          <div className="flex flex-col items-end gap-0.5">
            <span className="text-muted text-xs">학기 평점</span>
            <span className="text-primary-strong text-[22px] font-extrabold tracking-[-0.02em]">
              {term.gpa.toFixed(2)}
            </span>
          </div>
        )}
      </div>
      {editable ? (
        <PlanItems items={term.items} pending={removePlan.isPending} onRemove={remove} />
      ) : (
        <>
          <div className="flex items-center gap-1.5 pt-2.5 pb-1.5">
            <h3 className="text-muted text-[13.5px] font-bold">교과</h3>
            <RecordTag />
          </div>
          <TakenCourses courses={courses} />
          <h3 className="text-muted pt-2.5 pb-1.5 text-[13.5px] font-bold">활동</h3>
          {activities.length > 0 && (
            <PastActivities items={activities} pending={removePast.isPending} onRemove={remove} />
          )}
          <button
            type="button"
            onClick={onAdd}
            className="border-line-dash text-primary press mt-2 flex min-h-12 w-full flex-none items-center justify-center rounded-[14px] border-[1.5px] border-dashed text-[14.5px] font-bold"
          >
            + 지난 활동 추가
          </button>
        </>
      )}
      {error && (
        <p role="alert" className="text-danger pt-2 text-[13px] font-semibold">
          {error}
        </p>
      )}
      {editable && (
        <>
          <button
            type="button"
            onClick={onAdd}
            className="border-line-dash text-primary-strong press mt-2 flex min-h-[52px] w-full flex-none items-center justify-center rounded-[14px] border-[1.5px] border-dashed text-[14.5px] font-bold"
          >
            + 과목·활동 담기
          </button>
          <SeniorsTermLink term={term} className="min-h-[52px] text-[14.5px]" />
          <Button onClick={onClose} className="mt-1.5 flex-none text-[16.5px]">
            완료
          </Button>
        </>
      )}
    </>
  );
}

/** 학기 상세를 담는 시트의 여백과 높이. */
export const termDetailSheet =
  "flex max-h-[86dvh] flex-col overflow-y-auto overscroll-contain px-6 pb-[34px]";

const row = "border-surface-2 flex items-center gap-2.5 border-t";

/** 이번 학기와 앞으로의 학기에 담긴 것. 담은 것은 뺄 수 있다. */
function PlanItems({
  items,
  pending,
  onRemove,
}: {
  items: RoadmapItem[];
  pending: boolean;
  onRemove: (item: RoadmapItem) => void;
}) {
  if (items.length === 0) {
    return (
      <p className="text-muted border-surface-2 border-t py-5 text-sm">아직 담은 것이 없어요.</p>
    );
  }
  return (
    <ul className="flex flex-col">
      {items.map((item, i) => (
        <li key={`${item.kind}-${item.name}-${i}`} className={cn(row, "min-h-14")}>
          <ItemName item={item} />
          <span className="text-muted flex-none text-[13px]">
            {item.credits !== null
              ? `${credits(item.credits)}학점`
              : item.points
                ? `${item.points}P`
                : ""}
          </span>
          {item.removable ? (
            <button
              type="button"
              onClick={() => onRemove(item)}
              disabled={pending}
              aria-label={`${item.name} 빼기`}
              className="text-muted flex min-h-11 min-w-11 flex-none items-center justify-end text-[13.5px] font-bold"
            >
              빼기
            </button>
          ) : (
            <span className="min-w-11 flex-none" />
          )}
        </li>
      ))}
    </ul>
  );
}

function ItemName({ item }: { item: RoadmapItem }) {
  return (
    <span className="flex min-w-0 flex-1 flex-col gap-px py-1.5">
      <span className="flex items-center gap-1.5">
        <span className="text-[15px] font-semibold">{item.name}</span>
        {item.retake && <RetakeBadge />}
      </span>
      {/* 학기 상세는 이름 아래 줄에 "2트랙 · 전기"처럼 적는다. 로드맵 메인은 이름 옆 색 태그로 보인다 */}
      <span className="text-muted text-[12.5px]">
        {item.tag}
        {item.major && (
          <>
            {" · "}
            <MajorText major={item.major} />
          </>
        )}
        {item.assigned && " · 학교가 반을 배정해요"}
      </span>
    </span>
  );
}

/** 지난 학기에 들은 과목과 성적. 담았지만 듣지 못한 과목은 성적 자리에 "못 들음"이라고 적는다. */
function TakenCourses({ courses }: { courses: RoadmapItem[] }) {
  return (
    <ul className="flex flex-col">
      {courses.map((item, i) => (
        <li key={`${item.kind}-${item.name}-${i}`} className={cn(row, "min-h-[50px]")}>
          <ItemName item={item} />
          <span className="text-muted flex-none text-[13px]">{credits(item.credits ?? 0)}학점</span>
          <span
            className={cn(
              "min-w-9 flex-none text-right font-bold",
              item.missed ? "text-danger text-[13px]" : "text-[15px]",
            )}
          >
            {item.missed ? "못 들음" : (item.grade ?? (item.kind === "course" ? "" : "담음"))}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** 지난 학기에 한 활동. ⋯을 눌러 지운다. */
function PastActivities({
  items,
  pending,
  onRemove,
}: {
  items: RoadmapItem[];
  pending: boolean;
  onRemove: (item: RoadmapItem) => void;
}) {
  return (
    <ul className="flex flex-col">
      {items.map((item, i) => (
        <li key={`${item.kind}-${item.name}-${i}`} className={cn(row, "min-h-[50px]")}>
          <span className="bg-primary-soft text-primary-strong flex-none rounded-md px-1.5 py-0.5 text-[11.5px] font-bold">
            {item.tag}
          </span>
          <span className="min-w-0 flex-1 text-[15px] font-semibold">{item.name}</span>
          {item.removable && (
            <PopMenu
              label={`${item.name} 메뉴`}
              up
              disabled={pending}
              items={[{ label: "삭제", danger: true, onClick: () => onRemove(item) }]}
            />
          )}
        </li>
      ))}
    </ul>
  );
}
