"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence } from "motion/react";
import { useState } from "react";
import { Spinner } from "@/components/ui";
import { LoadError } from "@/components/ui/LoadError";
import { errorMessage } from "@/lib/api";
import { queryKeys } from "@/lib/queryKeys";
import { toast } from "@/stores/toastStore";
import type { JobRun, JobStatus } from "@/types/admin";
import { cn } from "@/utils/cn";
import { dayWord, timeLabel } from "@/utils/date";
import { withEul } from "@/utils/korean";
import { adminApi } from "../api";
import { Ask } from "../components/Modal";
import { Empty, Page, PageHead, Panel } from "../components/parts";

const COLUMNS =
  "grid grid-cols-[146px_120px_100px_minmax(0,1fr)_90px] items-center gap-5 px-6 border-surface-2";

const STATUS: Record<JobStatus, { label: string; className: string }> = {
  running: { label: "실행 중", className: "text-primary-strong font-bold" },
  ok: { label: "성공", className: "text-muted font-medium" },
  check: { label: "확인 필요", className: "text-warn font-bold" },
  failed: { label: "실패", className: "text-danger font-bold" },
  blocked: { label: "막힘", className: "text-danger font-bold" },
};

/** 실행 결과를 한 줄과, 있으면 그 아래 작은 줄로 적는다. */
function resultOf(run: JobRun): { main: string | null; sub?: string } {
  const { majors } = run;
  if (run.status === "blocked") return { main: "학교 사이트에서 접속을 막음" };
  if (run.status === "failed") {
    return majors.length > 0
      ? { main: `강의 없는 전공 ${majors.length}곳`, sub: majors.map((m) => m.name).join(", ") }
      : { main: run.note };
  }
  if (majors.length > 0) {
    return {
      main: `강의 줄어든 전공 ${majors.length}곳`,
      sub: majors.map((m) => `${m.name} ${m.before}개 → ${m.after}개`).join(", "),
    };
  }
  if (run.unread > 0) return { main: `가져오지 못한 분반 ${run.unread}개` };
  if (run.photos !== null) {
    return {
      main: run.posts ? `사진 ${run.photos}장, 글 ${run.posts}개 삭제` : `${run.photos}장 삭제`,
    };
  }
  if (run.saved === null) return { main: null };
  return { main: `${run.saved.toLocaleString()}${run.job === "lectures" ? "개" : "건"} 저장` };
}

const took = (seconds: number | null) =>
  seconds === null
    ? ""
    : seconds < 60
      ? `${seconds}초`
      : `${Math.floor(seconds / 60)}분 ${seconds % 60}초`;

/** 자동 작업 (시안 A7, A8). 학교 사이트를 읽는 수집은 정해진 시각에만 돌고, 사진 정리만 지금 돌릴 수 있다. */
export function JobsScreen() {
  const client = useQueryClient();
  const view = useQuery({
    queryKey: queryKeys.adminJobs,
    queryFn: adminApi.jobs,
    // 돌고 있는 작업이 있으면 끝날 때까지 지켜본다
    refetchInterval: (query) =>
      query.state.data?.runs.some((run) => run.status === "running") ? 10_000 : false,
  });
  const [asking, setAsking] = useState<string | null>(null);
  const run = useMutation({
    mutationFn: adminApi.runPhotos,
    onMutate: () => setAsking(null),
    onSuccess: ({ ok }) => toast(ok ? "사진 정리를 마쳤어요" : "지우지 못한 사진이 있어요"),
    onError: (error) => toast(errorMessage(error)),
    // 실패해도 실행 기록은 남는다
    onSettled: () => client.invalidateQueries({ queryKey: queryKeys.adminJobs }),
  });
  const runs = view.data?.runs ?? [];
  /** 오늘 학교가 막은 작업은 오늘 다시 하지 않는다 */
  const stopped = (name: string) =>
    runs.some((r) => r.job === name && r.status === "blocked" && dayWord(r.at) === "오늘");

  return (
    <Page>
      <PageHead title="자동 작업" />
      {view.isError && <LoadError error={view.error} />}
      {view.isPending && <Spinner />}
      {view.data && (
        <>
          <Panel>
            <ul>
              {view.data.jobs.map((job) => (
                <li
                  key={job.name}
                  className="border-surface-2 flex min-h-[68px] flex-wrap items-center gap-x-3.5 gap-y-1 border-t px-6 py-3 first:border-t-0"
                >
                  <span className="w-[110px] text-[16.5px] font-extrabold tracking-[-0.02em]">
                    {job.label}
                  </span>
                  <span className="text-muted text-[14.5px] font-medium tabular-nums">
                    매일 {job.times.join(", ")}
                  </span>
                  {stopped(job.name) && (
                    <span className="bg-danger-soft text-danger rounded-lg px-2.5 py-[5px] text-[12.5px] font-bold">
                      오늘 중단
                    </span>
                  )}
                  {job.runnable && (
                    <button
                      type="button"
                      onClick={() => setAsking(job.label)}
                      disabled={run.isPending}
                      className="border-primary-line text-primary-strong press disabled:bg-surface disabled:text-muted ml-auto h-10 w-28 rounded-xl border bg-white text-sm font-bold disabled:border-transparent"
                    >
                      {run.isPending ? "실행 중" : "지금 실행"}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </Panel>
          <Panel className="overflow-x-auto">
            {runs.length === 0 ? (
              <Empty>실행 기록이 없어요</Empty>
            ) : (
              <div role="table" aria-label="실행 기록" className="min-w-[820px]">
                <div
                  role="row"
                  className={cn(COLUMNS, "text-muted min-h-[46px] text-[13px] font-bold")}
                >
                  <span role="columnheader">시각</span>
                  <span role="columnheader">작업</span>
                  <span role="columnheader">결과</span>
                  <span role="columnheader">내용</span>
                  <span role="columnheader" className="text-right">
                    걸린 시간
                  </span>
                </div>
                {runs.map((item) => (
                  <RunRow key={item.id} run={item} />
                ))}
              </div>
            )}
          </Panel>
        </>
      )}
      <AnimatePresence>
        {asking && (
          <Ask
            key="run"
            title={`${withEul(asking)} 지금 실행할까요?`}
            confirm="지금 실행"
            onConfirm={() => run.mutate()}
            onClose={() => setAsking(null)}
          />
        )}
      </AnimatePresence>
    </Page>
  );
}

function RunRow({ run }: { run: JobRun }) {
  const { main, sub } = resultOf(run);
  const status = STATUS[run.status];
  return (
    <div role="row" className={cn(COLUMNS, "min-h-14 border-t py-3 text-[14.5px]")}>
      <span role="cell" className="font-semibold tabular-nums">
        {dayWord(run.at)} {timeLabel(run.at)}
      </span>
      <span role="cell" className="font-semibold">
        {run.label}
      </span>
      <span role="cell" className={status.className}>
        {status.label}
      </span>
      <span role="cell" className="flex min-w-0 flex-col gap-[3px] break-keep">
        <span className="font-medium">{main}</span>
        {sub && <span className="text-muted text-[13.5px] leading-snug">{sub}</span>}
      </span>
      <span role="cell" className="text-muted text-right text-sm font-medium tabular-nums">
        {took(run.seconds)}
      </span>
    </div>
  );
}
