"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { Notice, Spinner } from "@/components/ui";
import { LoadError } from "@/components/ui/LoadError";
import { errorMessage } from "@/lib/api";
import { queryKeys } from "@/lib/queryKeys";
import { toast } from "@/stores/toastStore";
import type { Graduation, GraduationStandard } from "@/types/admin";
import { adminApi } from "../api";
import { HistoryDrawer } from "../components/HistoryDrawer";
import { Ask, Facts } from "../components/Modal";
import { HeadActions, HeadButton, Panel } from "../components/parts";
import { useLeave, useUnsaved } from "../components/useUnsaved";
import { peopleLabel } from "../format";
import { AddCohortDialog } from "./AddCohortDialog";
import { CoursesDialog } from "./CoursesDialog";
import { hasBlank, liberalTotal, majorTotal, rangeName, sameGraduation } from "./standard";
import { StandardColumn } from "./StandardColumn";

/** 저장하지 않고 고치는 중인 것 */
type Edit = {
  /** 고치기 시작했을 때의 version. 고치는 동안 새로 받아도 바꾸지 않는다 */
  version: number;
  value: Graduation;
  /** 고치기 시작했을 때의 값. 달라진 것이 있는지 본다 */
  start: Graduation;
};
type Edits = Record<number, Edit>;
type Open = { of: "add" | "history" } | { of: "apply" | "discard" | "courses"; cohort: number };

const drop = (edits: Edits, cohort: number): Edits =>
  Object.fromEntries(Object.entries(edits).filter(([key]) => Number(key) !== cohort));

/** 학번별 공통 요건 (시안 A1). 학번 묶음을 옆으로 늘어놓고, 묶음마다 그 자리에서 바로 고친다. */
export function CommonRules() {
  const client = useQueryClient();
  const view = useQuery({ queryKey: queryKeys.adminGraduation, queryFn: adminApi.graduation });
  const [edits, setEdits] = useState<Edits>({});
  const [open, setOpen] = useState<Open | null>(null);
  /** 적용하려 했는데 빈칸이 있어서 알리는 중인 학번 묶음 */
  const [checked, setChecked] = useState<number | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const standards = view.data?.standards ?? [];
  const byCohort = (cohort: number) => standards.find((s) => s.cohort_from === cohort);
  /** 칸에 보일 값: 고치는 중인 것, 임시 저장한 것, 적용 중인 것 순서다 */
  const valueOf = (s: GraduationStandard) => edits[s.cohort_from]?.value ?? s.draft ?? s.active;

  const change = (standard: GraduationStandard, value: Graduation) => {
    const { cohort_from: cohort, version, draft, active } = standard;
    const start = edits[cohort]?.start ?? draft ?? active;
    if (!start) return;
    // 처음 값으로 돌아왔으면 고친 것이 없는 것이다
    setEdits(
      sameGraduation(value, start)
        ? drop(edits, cohort)
        : { ...edits, [cohort]: { version: edits[cohort]?.version ?? version, value, start } },
    );
  };
  const forget = (cohort: number) => {
    setEdits((now) => drop(now, cohort));
    setChecked(null);
    setProblem(null);
  };
  const leave = useLeave();
  const leaving = useUnsaved(Object.keys(edits).length > 0, () => {
    setEdits({});
    setChecked(null);
    setProblem(null);
  });
  const refresh = () => client.invalidateQueries({ queryKey: queryKeys.adminGraduation });
  const fail = (error: unknown) => {
    setOpen(null);
    setProblem(errorMessage(error));
  };
  /** 저장하고 새 값을 받은 뒤에 고치던 것을 비운다. 먼저 비우면 앞의 값이 잠깐 보인다 */
  const settle = async (cohort: number, message: string) => {
    await refresh();
    setOpen(null);
    forget(cohort);
    toast(message);
  };
  const versionOf = (s: GraduationStandard) => edits[s.cohort_from]?.version ?? s.version;
  const save = useMutation({
    mutationFn: ({ standard, value }: { standard: GraduationStandard; value: Graduation }) =>
      adminApi.saveGraduation(standard.cohort_from, versionOf(standard), value),
    onSuccess: (_, { standard }) => settle(standard.cohort_from, "임시 저장했어요"),
    onError: fail,
  });
  const apply = useMutation({
    mutationFn: ({ standard, value }: { standard: GraduationStandard; value: Graduation }) =>
      adminApi.applyGraduation(standard.cohort_from, versionOf(standard), value),
    onSuccess: (_, { standard }) => settle(standard.cohort_from, "적용했어요"),
    onError: fail,
  });
  const discard = useMutation({
    mutationFn: (standard: GraduationStandard) =>
      adminApi.discardGraduation(standard.cohort_from, standard.version),
    onSuccess: (_, standard) => settle(standard.cohort_from, "임시 저장한 기준을 삭제했어요"),
    onError: fail,
  });
  const busy = save.isPending || apply.isPending || discard.isPending;
  const ask = (standard: GraduationStandard, value: Graduation) => {
    const { cohort_from: cohort } = standard;
    const blank = hasBlank(value);
    setChecked(blank ? cohort : null);
    setProblem(blank ? `${rangeName(standard)} 기준의 빈칸을 모두 채워 주세요.` : null);
    if (!blank) setOpen({ of: "apply", cohort });
  };

  // 최근 학번이 오른쪽 끝에 있으므로 처음에 그쪽을 보여준다
  const board = useRef<HTMLDivElement>(null);
  const count = standards.length;
  useEffect(() => {
    const last = board.current?.lastElementChild;
    if (last instanceof HTMLElement) board.current?.scrollTo({ left: last.offsetLeft });
  }, [count]);

  const picked = open && "cohort" in open ? byCohort(open.cohort) : undefined;
  const value = picked && valueOf(picked);
  const editable = view.data?.editable ?? false;

  return (
    <>
      <HeadActions>
        {view.data && (
          <>
            {/* 되돌리면 칸의 값이 바뀌므로, 저장하지 않은 것이 있으면 먼저 묻는다 */}
            <HeadButton onClick={() => leave(() => setOpen({ of: "history" }))}>
              변경 이력
            </HeadButton>
            {editable && (
              <HeadButton tone="primary" onClick={() => setOpen({ of: "add" })}>
                + 학번별 기준 추가
              </HeadButton>
            )}
          </>
        )}
      </HeadActions>
      {problem && <Notice tone="danger">{problem}</Notice>}
      {view.isError && <LoadError error={view.error} />}
      {view.isPending && <Spinner />}
      {view.data && (
        <Panel className="p-3 sm:p-4">
          {/* 한 번에 보이는 것보다 학번 묶음이 많으면 옆으로 넘겨 본다. 왼쪽에 더 있는 것을 알 수 있게 막대를 늘 보인다 */}
          <div
            ref={board}
            // 저장하는 동안 적은 것은 저장되지 않으므로 받지 않는다
            inert={busy}
            className="[&::-webkit-scrollbar-thumb]:bg-line-dash [&::-webkit-scrollbar-track]:bg-surface-2 @container relative flex min-w-0 overflow-x-auto overscroll-x-contain [&::-webkit-scrollbar]:h-2.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-track]:rounded-full"
          >
            {standards.map((standard, i) => {
              const { cohort_from: cohort } = standard;
              const shown = valueOf(standard);
              if (!shown) return null;
              return (
                <StandardColumn
                  key={cohort}
                  standard={standard}
                  value={shown}
                  latest={i === standards.length - 1}
                  edit={
                    editable
                      ? {
                          dirty: cohort in edits,
                          checked: checked === cohort,
                          onChange: (next) => change(standard, next),
                          onUndo: () => forget(cohort),
                          onSave: () => save.mutate({ standard, value: shown }),
                          onDiscard: () => setOpen({ of: "discard", cohort }),
                          onApply: () => ask(standard, shown),
                        }
                      : undefined
                  }
                  onCourses={() => setOpen({ of: "courses", cohort })}
                />
              );
            })}
          </div>
        </Panel>
      )}
      <AnimatePresence>
        {open?.of === "add" && (
          <AddCohortDialog
            key="add"
            standards={standards}
            onAdded={async () => {
              await refresh();
              setOpen(null);
            }}
            onClose={() => setOpen(null)}
          />
        )}
        {open?.of === "apply" && picked && value && (
          <Ask
            key="apply"
            title={`${rangeName(picked)} 기준을 적용할까요?`}
            confirm="적용하기"
            pending={apply.isPending}
            onConfirm={() => apply.mutate({ standard: picked, value })}
            onClose={() => setOpen(null)}
          >
            <Facts
              rows={[
                { name: "적용할 학생", value: peopleLabel(picked.students) },
                { name: "졸업학점", value: `${value.total}학점` },
                { name: "전공", value: `${majorTotal(value)}학점` },
                { name: "교양", value: `${liberalTotal(value)}학점 이상` },
                { name: "비교과", value: `${value.points?.toLocaleString()}포인트` },
                { name: "평점", value: `${value.gpa?.toFixed(1)} 이상` },
              ]}
            />
          </Ask>
        )}
        {open?.of === "discard" && picked && (
          <Ask
            key="discard"
            title={`임시 저장한 ${rangeName(picked)} 기준을 삭제할까요?`}
            confirm="삭제"
            tone="danger"
            pending={discard.isPending}
            onConfirm={() => discard.mutate(picked)}
            onClose={() => setOpen(null)}
          />
        )}
        {open?.of === "history" && (
          <HistoryDrawer
            key="history"
            of={queryKeys.adminGraduation}
            load={adminApi.graduationHistory}
            restore={
              editable
                ? ({ key, id }) =>
                    adminApi.restoreGraduation(key, byCohort(Number(key))?.version ?? 0, id)
                : undefined
            }
            nameOf={(key) => {
              const standard = byCohort(Number(key));
              return standard ? rangeName(standard) : `${key}학번`;
            }}
            onClose={() => setOpen(null)}
          />
        )}
        {open?.of === "courses" && picked && value && (
          <CoursesDialog
            key="courses"
            title={`${rangeName(picked)} 교양필수`}
            courses={value.courses}
            onSave={
              editable
                ? (next) => {
                    // 과목을 정했으면 교양필수 학점은 그 합계다
                    const sum = next.reduce((n, c) => n + c.credits, 0);
                    change(picked, {
                      ...value,
                      courses: next,
                      liberal_basic: next.length > 0 ? sum : value.liberal_basic,
                    });
                    setOpen(null);
                  }
                : undefined
            }
            onClose={() => setOpen(null)}
          />
        )}
      </AnimatePresence>
      {leaving}
    </>
  );
}
