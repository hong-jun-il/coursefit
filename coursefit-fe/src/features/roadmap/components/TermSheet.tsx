"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui";
import { useSaveProgram } from "@/hooks/usePrograms";
import { errorMessage } from "@/lib/api";
import { queryKeys } from "@/lib/queryKeys";
import type { RoadmapItem, RoadmapTerm } from "@/types/roadmap";
import { cn } from "@/utils/cn";
import { credits } from "@/utils/format";
import { roadmapApi } from "../api";
import { Pending } from "./Pending";

const BADGE = {
  done: { text: "이수", className: "bg-surface-2 text-muted" },
  current: { text: "수강 중", className: "bg-primary-soft text-primary-strong" },
  planned: { text: "계획", className: "bg-primary-soft text-primary-strong" },
} as const;

/** 3b-3 · 3b-4 학기 상세: 지난 학기는 보기만, 앞으로의 학기는 계획에서 뺄 수 있다. */
export function TermSheet({ term, onClose }: { term: RoadmapTerm; onClose: () => void }) {
  const client = useQueryClient();
  const sheet = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const editable = term.state !== "done";
  const courses = term.items.filter((item) => item.credits !== null);

  const removePlan = useMutation({
    mutationFn: roadmapApi.removeItem,
    onSuccess: () => {
      setError(null);
      client.invalidateQueries({ queryKey: queryKeys.roadmap });
      client.invalidateQueries({ queryKey: queryKeys.home });
    },
    onError: (e) => setError(errorMessage(e)),
  });
  const saveProgram = useSaveProgram();

  useEffect(() => {
    sheet.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const remove = (item: RoadmapItem) => {
    if (item.kind === "program" && item.program_id !== undefined) {
      saveProgram.mutate({ id: item.program_id, saved: false });
    } else if (item.plan_index !== undefined) {
      removePlan.mutate({
        year: term.year,
        term: term.term,
        index: item.plan_index,
        name: item.name,
      });
    }
  };

  const badge = BADGE[term.state];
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
        aria-label={`${term.year}학년 ${term.term}학기`}
        tabIndex={-1}
        className="relative flex max-h-[86dvh] w-full max-w-[430px] flex-col overflow-y-auto rounded-t-3xl bg-white px-6 pt-2.5 pb-[30px] outline-none"
        initial={{ y: "100%" }}
        animate={{ y: 0 }}
        exit={{ y: "100%" }}
        transition={{ duration: 0.25, ease: "easeOut" }}
      >
        <span
          aria-hidden="true"
          className="bg-line-strong h-1 w-10 flex-none self-center rounded-full"
        />
        <div className="flex items-end justify-between gap-2.5 pt-4 pb-3">
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <h2 className="text-[22px] font-extrabold tracking-[-0.03em]">
                {term.year}학년 {term.term}학기
              </h2>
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
                : `${courses.length}과목 · ${credits(term.credits)}학점`}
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
        {term.items.length === 0 ? (
          <p className="text-muted border-surface-2 border-t py-5 text-sm">
            아직 담은 것이 없어요.
          </p>
        ) : (
          <ul className="flex flex-col">
            {term.items.map((item, i) => (
              <li
                key={`${item.kind}-${item.name}-${i}`}
                className={cn(
                  "border-surface-2 flex items-center gap-2.5 border-t",
                  editable ? "min-h-14" : "min-h-[50px]",
                )}
              >
                <span className="flex min-w-0 flex-1 flex-col gap-px py-1.5">
                  <span className="text-[15px] font-semibold">{item.name}</span>
                  <span className="text-muted text-[12.5px]">
                    {item.tag}
                    {item.assigned && " · 학교가 반을 배정해요"}
                  </span>
                </span>
                <span className="text-muted flex-none text-[13px]">
                  {item.credits !== null
                    ? `${credits(item.credits)}학점`
                    : item.points
                      ? `${item.points}P`
                      : ""}
                </span>
                {!editable ? (
                  <span className="w-9 flex-none text-right text-[15px] font-bold">
                    {item.grade ?? (item.kind === "course" ? "" : "담음")}
                  </span>
                ) : item.removable ? (
                  <button
                    type="button"
                    onClick={() => remove(item)}
                    disabled={removePlan.isPending}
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
        )}
        {error && (
          <p role="alert" className="text-danger-strong pt-2 text-[13px] font-semibold">
            {error}
          </p>
        )}
        {editable ? (
          <>
            <Pending className="border-line-strong text-primary-strong mt-2 flex min-h-[52px] w-full flex-none items-center justify-center rounded-[14px] border-[1.5px] border-dashed text-[14.5px] font-bold">
              + 과목·활동 담기
            </Pending>
            <Pending className="text-primary-strong flex min-h-[52px] w-full flex-none items-center gap-2.5 text-left text-[14.5px] font-bold">
              <span className="flex-1">선배들이 이 학기에 들은 과목 보기</span>
              <span className="text-lg">›</span>
            </Pending>
            <Button onClick={onClose} className="mt-1.5 flex-none text-[16.5px]">
              완료
            </Button>
          </>
        ) : (
          <p className="text-muted pt-3 text-[12.5px] leading-normal">
            종정시에서 불러온 기록이라 여기서는 고칠 수 없어요.
          </p>
        )}
      </motion.div>
    </div>
  );
}
