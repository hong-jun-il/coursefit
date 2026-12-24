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
import { HeadActions, HeadButton, Panel, TextButton } from "../components/parts";
import { useLeave, useUnsaved } from "../components/useUnsaved";
import { peopleLabel } from "../format";
import { AddCohortDialog } from "./AddCohortDialog";
import { CoursesDialog } from "./CoursesDialog";
import { hasBlank, liberalTotal, majorTotal, rangeName } from "./standard";
import { RowNames, StandardColumn } from "./StandardColumn";

type Editing = {
  cohort: number;
  /** 고치기 시작했을 때의 version. 고치는 동안 새로 받아도 바꾸지 않는다 */
  version: number;
  value: Graduation;
  /** 고치기 시작했을 때의 값. 달라진 것이 있는지 본다 */
  start: Graduation;
  /** 적용하려 했는데 빈칸이 있어서 알리는 중인지 */
  checked: boolean;
};
type Open = "add" | "history" | "apply" | "discard" | null;

/** 학번별 공통 요건 (시안 A1). 학번 묶음을 옆으로 늘어놓고, 하나씩 골라 그 자리에서 고친다. */
export function CommonRules() {
  const client = useQueryClient();
  const view = useQuery({ queryKey: queryKeys.adminGraduation, queryFn: adminApi.graduation });
  const [editing, setEditing] = useState<Editing | null>(null);
  const [open, setOpen] = useState<Open>(null);
  /** 교양필수 과목을 보고 있는 학번 묶음 */
  const [courses, setCourses] = useState<number | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const standards = view.data?.standards ?? [];
  const byCohort = (cohort: number) => standards.find((s) => s.cohort_from === cohort);
  const current = editing ? byCohort(editing.cohort) : undefined;
  const dirty = editing !== null && JSON.stringify(editing.value) !== JSON.stringify(editing.start);

  const begin = (standard: GraduationStandard) => {
    const value = standard.draft ?? standard.active;
    if (!value) return;
    setProblem(null);
    const { cohort_from: cohort, version } = standard;
    setEditing({ cohort, version, value, start: value, checked: false });
  };
  const end = () => {
    setOpen(null);
    setProblem(null);
    setEditing(null);
  };
  const leave = useLeave();
  const leaving = useUnsaved(dirty, end);
  const refresh = () => client.invalidateQueries({ queryKey: queryKeys.adminGraduation });
  const fail = (error: unknown) => {
    setOpen(null);
    setProblem(errorMessage(error));
  };
  const save = useMutation({
    mutationFn: ({ cohort, version, value }: Editing) =>
      adminApi.saveGraduation(cohort, version, value),
    onSuccess: async () => {
      await refresh();
      end();
      toast("임시 저장했어요");
    },
    onError: fail,
  });
  const apply = useMutation({
    mutationFn: ({ cohort, version, value }: Editing) =>
      adminApi.applyGraduation(cohort, version, value),
    onSuccess: async () => {
      await refresh();
      end();
      toast("적용했어요");
    },
    onError: fail,
  });
  const discard = useMutation({
    mutationFn: ({ cohort, version }: Editing) => adminApi.discardGraduation(cohort, version),
    onSuccess: async () => {
      await refresh();
      end();
      toast("작성 중인 기준을 삭제했어요");
    },
    onError: fail,
  });
  const busy = save.isPending || apply.isPending || discard.isPending;

  // 최근 학번이 오른쪽 끝에 있으므로 처음에 그쪽을 보여준다
  const board = useRef<HTMLDivElement>(null);
  const count = standards.length;
  useEffect(() => {
    const last = board.current?.lastElementChild;
    if (last instanceof HTMLElement) board.current?.scrollTo({ left: last.offsetLeft });
  }, [count]);

  const seen = courses === null ? undefined : byCohort(courses);
  const seenCourses =
    editing && editing.cohort === courses
      ? editing.value.courses
      : ((seen?.active ?? seen?.draft)?.courses ?? []);

  return (
    <>
      <HeadActions>
        {editing ? (
          <>
            {current?.draft && (
              <TextButton tone="danger" className="mr-2" onClick={() => setOpen("discard")}>
                작성 중인 기준 삭제
              </TextButton>
            )}
            <HeadButton onClick={() => leave(end)}>취소</HeadButton>
            <HeadButton onClick={() => save.mutate(editing)} disabled={busy}>
              임시 저장
            </HeadButton>
            <HeadButton
              tone="primary"
              disabled={busy}
              onClick={() => {
                setProblem(null);
                setEditing({ ...editing, checked: true });
                if (hasBlank(editing.value)) setProblem("빈칸을 모두 채워 주세요.");
                else setOpen("apply");
              }}
            >
              적용하기
            </HeadButton>
          </>
        ) : (
          view.data && (
            <>
              <HeadButton onClick={() => setOpen("history")}>변경 이력</HeadButton>
              {view.data.editable && (
                <HeadButton tone="primary" onClick={() => setOpen("add")}>
                  + 학번별 기준 추가
                </HeadButton>
              )}
            </>
          )
        )}
      </HeadActions>
      {problem && <Notice tone="danger">{problem}</Notice>}
      {view.isError && <LoadError error={view.error} />}
      {view.isPending && <Spinner />}
      {view.data && (
        <Panel className="flex px-3 pt-3.5 pb-[18px] sm:px-5">
          <RowNames />
          {/* 한 번에 보이는 것보다 학번 묶음이 많으면 옆으로 넘겨 본다. 왼쪽에 더 있는 것을 알 수 있게 막대를 늘 보인다 */}
          <div
            ref={board}
            // 저장하는 동안 적은 것은 저장되지 않으므로 받지 않는다
            inert={busy}
            className="[&::-webkit-scrollbar-thumb]:bg-line-dash [&::-webkit-scrollbar-track]:bg-surface-2 @container relative flex min-w-0 flex-1 overflow-x-auto overscroll-x-contain [&::-webkit-scrollbar]:h-2.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-track]:rounded-full"
          >
            {standards.map((standard, i) => {
              const mine = editing?.cohort === standard.cohort_from;
              return (
                <StandardColumn
                  key={standard.cohort_from}
                  standard={standard}
                  latest={i === standards.length - 1}
                  edit={
                    mine
                      ? {
                          value: editing.value,
                          checked: editing.checked,
                          onChange: (value) => setEditing({ ...editing, value }),
                        }
                      : undefined
                  }
                  action={
                    view.data.editable &&
                    !editing && <EditButton standard={standard} onClick={() => begin(standard)} />
                  }
                  onCourses={() => setCourses(standard.cohort_from)}
                />
              );
            })}
          </div>
        </Panel>
      )}
      <AnimatePresence>
        {open === "add" && (
          <AddCohortDialog
            key="add"
            standards={standards}
            onAdded={async (cohort) => {
              setOpen(null);
              const { standards: found } = await client.fetchQuery({
                queryKey: queryKeys.adminGraduation,
                queryFn: adminApi.graduation,
              });
              // 만들자마자 고칠 수 있게 바로 연다
              const made = found.find((s) => s.cohort_from === cohort);
              if (made) begin(made);
            }}
            onClose={() => setOpen(null)}
          />
        )}
        {open === "apply" && editing && current && (
          <Ask
            key="apply"
            title={`${rangeName(current)} 기준을 적용할까요?`}
            confirm="적용하기"
            pending={apply.isPending}
            onConfirm={() => apply.mutate(editing)}
            onClose={() => setOpen(null)}
          >
            <Facts
              rows={[
                { name: "적용할 학생", value: peopleLabel(current.students) },
                { name: "졸업학점", value: `${editing.value.total}학점` },
                { name: "전공", value: `${majorTotal(editing.value)}학점` },
                { name: "교양", value: `${liberalTotal(editing.value)}학점 이상` },
                { name: "비교과", value: `${editing.value.points?.toLocaleString()}포인트` },
                { name: "평점", value: `${editing.value.gpa?.toFixed(1)} 이상` },
              ]}
            />
          </Ask>
        )}
        {open === "discard" && editing && current && (
          <Ask
            key="discard"
            title={`작성 중인 ${rangeName(current)} 기준을 삭제할까요?`}
            confirm="삭제"
            tone="danger"
            pending={discard.isPending}
            onConfirm={() => discard.mutate(editing)}
            onClose={() => setOpen(null)}
          />
        )}
        {open === "history" && (
          <HistoryDrawer
            key="history"
            of={queryKeys.adminGraduation}
            load={adminApi.graduationHistory}
            restore={
              view.data?.editable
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
        {seen && (
          <CoursesDialog
            key="courses"
            title={`${rangeName(seen)} 교양필수`}
            courses={seenCourses}
            onSave={
              editing && editing.cohort === courses
                ? (next) => {
                    // 과목을 정했으면 교양필수 학점은 그 합계다
                    const sum = next.reduce((n, c) => n + c.credits, 0);
                    const value = {
                      ...editing.value,
                      courses: next,
                      liberal_basic: next.length > 0 ? sum : editing.value.liberal_basic,
                    };
                    setEditing({ ...editing, value });
                    setCourses(null);
                  }
                : undefined
            }
            onClose={() => setCourses(null)}
          />
        )}
      </AnimatePresence>
      {leaving}
    </>
  );
}

/** 적용한 적이 없는 기준은 눈에 띄는 단추로, 나머지는 글자로 둔다. */
function EditButton({ standard, onClick }: { standard: GraduationStandard; onClick: () => void }) {
  const name = `${rangeName(standard)} `;
  if (standard.active) {
    return (
      <TextButton onClick={onClick} aria-label={name + (standard.draft ? "이어서 작성" : "수정")}>
        {standard.draft ? "이어서 작성" : "수정"}
      </TextButton>
    );
  }
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${name}이어서 작성`}
      className="bg-primary press h-8 flex-none rounded-[9px] px-[13px] text-[13.5px] font-bold text-white"
    >
      이어서 작성
    </button>
  );
}
