"use client";

import { useMutation } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { errorMessage } from "@/lib/api";
import type { GraduationStandard } from "@/types/admin";
import { cn } from "@/utils/cn";
import { adminApi } from "../api";
import { Facts, Modal, ModalButtons } from "../components/Modal";
import { rangeName } from "./standard";

type Range = Pick<GraduationStandard, "cohort_from" | "cohort_to">;

/** 새 기준을 넣었을 때 학번이 어떻게 나뉘는지. 이미 있는 학번이면 null이다. */
function split(standards: Range[], start: number): { ranges: Range[]; at: number } | null {
  const starts = standards.map((s) => s.cohort_from);
  if (starts.includes(start)) return null;
  const all = [...starts, start].sort((a, b) => a - b);
  return {
    ranges: all.map((from, i) => ({
      cohort_from: from,
      cohort_to: (all[i + 1] ?? NaN) - 1 || null,
    })),
    at: all.indexOf(start),
  };
}

/** 학번별 기준 추가 (시안 A1-1). 지금 그 학번에 쓰는 기준을 옮겨 놓고 고치게 한다. */
export function AddCohortDialog({
  standards,
  onAdded,
  onClose,
}: {
  standards: GraduationStandard[];
  onAdded: (cohort: number) => void;
  onClose: () => void;
}) {
  const [text, setText] = useState(() => {
    const next = new Date().getFullYear() + 1;
    return standards.some((s) => s.cohort_from === next) ? "" : String(next);
  });
  const cohort = /^20\d\d$/.test(text) ? Number(text) : null;
  const plan = cohort === null ? null : split(standards, cohort);
  const before = plan && plan.at > 0 ? plan.ranges[plan.at - 1] : null;
  const was = before && standards.find((s) => s.cohort_from === before.cohort_from);
  const add = useMutation({
    mutationFn: (start: number) => adminApi.addGraduation(start),
    onSuccess: (_, start) => onAdded(start),
  });
  const problem =
    cohort !== null && plan === null
      ? "이미 기준이 있는 학번이에요."
      : add.isError
        ? errorMessage(add.error)
        : null;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (cohort !== null && plan) add.mutate(cohort);
  };
  return (
    <Modal title="학번별 기준 추가" width={500} onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col">
        <label className="flex flex-col gap-2">
          <span className="text-muted text-[13.5px] font-bold">시작 학번</span>
          <span
            className={cn(
              "focus-within:border-primary flex h-[50px] items-center gap-2 rounded-xl border-2 bg-white px-3.5 transition-colors duration-200",
              problem ? "border-danger" : "border-line-chip",
            )}
          >
            <input
              data-autofocus
              inputMode="numeric"
              maxLength={4}
              value={text}
              aria-invalid={problem !== null}
              aria-describedby="cohort-problem"
              onChange={(event) => {
                setText(event.target.value.replace(/\D/g, ""));
                add.reset();
              }}
              className="min-w-0 flex-1 bg-transparent text-xl font-extrabold tabular-nums outline-none"
            />
            <span className="text-muted text-sm font-semibold">학번부터</span>
          </span>
        </label>
        <p
          id="cohort-problem"
          role="alert"
          className="text-danger pt-2 text-[13.5px] font-semibold empty:hidden"
        >
          {problem}
        </p>
        {plan && (
          <>
            {/* 새 기준과 그 앞뒤만 보여준다 */}
            <div className="flex gap-1 py-[22px]">
              {plan.ranges.slice(Math.max(0, plan.at - 2), plan.at + 2).map((range) => (
                <span
                  key={range.cohort_from}
                  style={{
                    flexGrow:
                      range.cohort_to === null ? 3 : range.cohort_to - range.cohort_from + 1,
                  }}
                  className={cn(
                    "flex h-10 basis-0 items-center justify-center rounded-[10px] px-2 text-[13.5px] font-bold whitespace-nowrap tabular-nums",
                    range.cohort_from === cohort
                      ? "bg-primary text-white"
                      : "bg-surface-2 text-body",
                  )}
                >
                  {rangeName(range)}
                </span>
              ))}
            </div>
            <Facts
              rows={[
                { name: "새 기준", value: rangeName(plan.ranges[plan.at]) },
                ...(before && was
                  ? [
                      {
                        name: "바뀌는 기준",
                        value: (
                          <>
                            <s className="text-muted">{rangeName(was)}</s>
                            <span aria-label="에서"> → </span>
                            {rangeName(before)}
                          </>
                        ),
                      },
                    ]
                  : []),
              ]}
            />
          </>
        )}
        <ModalButtons
          confirm="만들기"
          disabled={!plan}
          pending={add.isPending}
          onCancel={onClose}
        />
      </form>
    </Modal>
  );
}
