"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { Spinner } from "@/components/ui";
import { LoadError } from "@/components/ui/LoadError";
import { useDebounced } from "@/hooks/useDebounced";
import { errorMessage } from "@/lib/api";
import { queryKeys } from "@/lib/queryKeys";
import { toast } from "@/stores/toastStore";
import type { DoneReport, PendingReport, ReportCounts, ReportKind } from "@/types/admin";
import { cn } from "@/utils/cn";
import { agoLabel, dateTimeLabel } from "@/utils/date";
import { adminApi } from "../api";
import { useAdmin } from "../components/AdminFrame";
import { UndoIcon } from "../components/icons";
import { Ask } from "../components/Modal";
import { Empty, LineTabs, PageHead, Panel, pickedRow, SearchBox } from "../components/parts";
import { useAddress } from "../components/useAddress";
import { kindName, ReasonChip } from "./parts";
import { ReportPanel } from "./ReportPanel";

type Tab = "pending" | "done";
type Target = { kind: ReportKind; id: number };

const keyOf = (item: Target) => `${item.kind}-${item.id}`;

/** 신고 (시안 A4, A6). 처리 전은 왼쪽에 목록, 오른쪽에 자세한 내용을 두고, 처리 완료는 표로 본다. */
export function ReportsScreen() {
  const [params, address] = useAddress();
  const tab: Tab = params.get("tab") === "done" ? "done" : "pending";
  const [word, setWord] = useState("");
  const query = useDebounced(word.trim());
  // 두 탭은 짜임이 달라 탭 줄도 새로 그려진다. 누른 탭이 초점을 잃지 않게 다시 옮긴다
  const screen = useRef<HTMLDivElement>(null);
  const switched = useRef(false);
  useEffect(() => {
    if (!switched.current) return;
    switched.current = false;
    screen.current?.querySelector<HTMLElement>('[role=tab][aria-selected="true"]')?.focus();
  }, [tab]);
  const open = (next: Tab) => {
    switched.current = true;
    address({ tab: next === "done" ? next : null, item: null });
  };
  return (
    // 목록과 자세한 내용이 따로 스크롤되고, 처리 단추는 늘 화면 아래에 보이게 높이를 화면에 맞춘다
    <div
      ref={screen}
      className="flex w-full max-w-[1320px] flex-1 flex-col gap-[18px] px-4 py-6 lg:h-dvh lg:min-h-[560px] lg:flex-none lg:px-8 lg:py-7"
    >
      <PageHead title="신고">
        <SearchBox
          label="글, 댓글 검색"
          value={word}
          onChange={setWord}
          className="w-[300px] max-w-full"
        />
      </PageHead>
      {tab === "pending" ? (
        <Pending
          query={query}
          picked={params.get("item")}
          onPick={(item) => address({ item })}
          onTab={() => open("done")}
        />
      ) : (
        <Done query={query} onTab={() => open("pending")} />
      )}
    </div>
  );
}

function Tabs({
  tab,
  counts,
  onTab,
}: {
  tab: Tab;
  counts: ReportCounts | undefined;
  onTab: () => void;
}) {
  return (
    <LineTabs
      size="md"
      label="신고 상태"
      className="flex-none px-5"
      value={tab}
      onChange={(next) => next !== tab && onTab()}
      tabs={[
        { id: "pending", label: "처리 전", count: counts?.pending, alert: true },
        { id: "done", label: "처리 완료", count: counts?.done },
      ]}
    />
  );
}

function Pending({
  query,
  picked,
  onPick,
  onTab,
}: {
  query: string;
  picked: string | null;
  onPick: (key: string | null) => void;
  onTab: () => void;
}) {
  const client = useQueryClient();
  const list = useQuery({
    queryKey: queryKeys.adminReportList("pending", query),
    queryFn: () => adminApi.pendingReports(query),
    placeholderData: (before) => before,
  });
  const items = list.data?.items ?? [];
  const current = items.find((item) => keyOf(item) === picked) ?? items[0];
  const refresh = async () => {
    await client.invalidateQueries({ queryKey: queryKeys.adminReports });
    void client.invalidateQueries({ queryKey: queryKeys.adminMe });
  };

  if (!list.data || items.length === 0) {
    return (
      <Panel className="flex flex-1 flex-col">
        <Tabs tab="pending" counts={list.data?.counts} onTab={onTab} />
        {list.isError ? (
          <div className="p-5">
            <LoadError error={list.error} />
          </div>
        ) : list.isPending ? (
          <Spinner />
        ) : (
          <Empty>{query ? "찾는 신고가 없어요" : "처리할 신고가 없어요"}</Empty>
        )}
      </Panel>
    );
  }
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 lg:flex-row">
      <Panel className="flex flex-none flex-col overflow-hidden lg:w-[380px]">
        <Tabs tab="pending" counts={list.data.counts} onTab={onTab} />
        <ul className="flex max-h-[40dvh] flex-col gap-1 overflow-y-auto p-2.5 lg:max-h-none lg:min-h-0 lg:flex-1">
          {items.map((item) => (
            <ReportRow
              key={keyOf(item)}
              item={item}
              on={item === current}
              onPick={() => onPick(keyOf(item))}
            />
          ))}
        </ul>
      </Panel>
      <ReportPanel
        key={keyOf(current)}
        kind={current.kind}
        id={current.id}
        topReason={current.reason}
        onDone={async () => {
          // 처리한 다음에는 목록에서 바로 아래의 것을 연다
          const at = items.indexOf(current);
          const next = items[at + 1] ?? items[at - 1];
          onPick(next ? keyOf(next) : null);
          await refresh();
        }}
      />
    </div>
  );
}

function ReportRow({ item, on, onPick }: { item: PendingReport; on: boolean; onPick: () => void }) {
  return (
    <li>
      <button
        type="button"
        aria-current={on ? "true" : undefined}
        onClick={onPick}
        className={cn(
          "flex w-full flex-col gap-[7px] rounded-xl px-4 py-[15px] text-left transition-colors duration-150",
          on ? pickedRow : "hover:bg-surface/70",
        )}
      >
        <span className="flex w-full items-center gap-2">
          <ReasonChip reason={item.reason} />
          <span className="text-muted text-[13px] font-semibold">{kindName(item.kind)}</span>
          <span className="text-muted ml-auto text-[13px] font-medium">{agoLabel(item.at)}</span>
        </span>
        <span className="line-clamp-2 text-[15px] leading-[1.4] font-bold tracking-[-0.015em] break-keep">
          {item.text}
        </span>
        <span
          className={cn(
            "text-[13px] font-bold tabular-nums",
            item.count >= MANY ? "text-danger" : "text-body",
          )}
        >
          신고 {item.count}명
        </span>
      </button>
    </li>
  );
}
/** 신고한 사람이 이만큼이면 빨갛게 보인다 */
const MANY = 3;

const RESULTS: Record<DoneReport["result"], string> = {
  removed: "삭제",
  kept: "이상 없음",
  restored: "복구",
};
const COLUMNS =
  "grid grid-cols-[120px_32px_minmax(0,1fr)_minmax(0,150px)_64px_96px_40px] items-center gap-2.5 border-surface-2 xl:grid-cols-[124px_36px_minmax(0,1fr)_160px_80px_104px_40px] xl:gap-3.5";

function Done({ query, onTab }: { query: string; onTab: () => void }) {
  const me = useAdmin();
  const client = useQueryClient();
  const [asking, setAsking] = useState<DoneReport | null>(null);
  const list = useQuery({
    queryKey: queryKeys.adminReportList("done", query),
    queryFn: () => adminApi.doneReports(query),
    placeholderData: (before) => before,
  });
  const restore = useMutation({
    mutationFn: (item: DoneReport) => adminApi.restoreReport(item.kind, item.id),
    onSuccess: async () => {
      setAsking(null);
      await client.invalidateQueries({ queryKey: queryKeys.adminReports });
      toast("복구했어요");
    },
    onError: (error) => toast(errorMessage(error)),
  });
  const items = list.data?.items ?? [];
  return (
    <Panel className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <Tabs
        tab="done"
        counts={list.data?.counts ?? { pending: me.reports, done: 0 }}
        onTab={onTab}
      />
      {list.isError && (
        <div className="p-5">
          <LoadError error={list.error} />
        </div>
      )}
      {list.isPending && <Spinner />}
      {list.data && items.length === 0 && (
        <Empty>{query ? "찾는 신고가 없어요" : "처리한 신고가 없어요"}</Empty>
      )}
      {items.length > 0 && (
        <div className="relative min-h-0 flex-1 overflow-auto px-5">
          <div role="table" aria-label="처리한 신고" className="min-w-[660px]">
            <div
              role="row"
              className={cn(
                COLUMNS,
                "text-muted sticky top-0 min-h-[46px] border-b bg-white text-[13px] font-bold",
              )}
            >
              <span role="columnheader">처리 시각</span>
              <span role="columnheader" aria-colspan={2} className="col-span-2">
                내용
              </span>
              <span role="columnheader">이유</span>
              <span role="columnheader">결과</span>
              <span role="columnheader">처리한 사람</span>
              <span role="columnheader" className="sr-only">
                되돌리기
              </span>
            </div>
            {items.map((item) => (
              <div
                key={keyOf(item)}
                role="row"
                className={cn(COLUMNS, "min-h-[60px] border-b text-sm last:border-b-0")}
              >
                <span role="cell" className="text-muted font-medium tabular-nums">
                  {dateTimeLabel(item.at)}
                </span>
                <span role="cell" className="text-muted font-semibold">
                  {kindName(item.kind)}
                </span>
                <span role="cell" className="truncate text-[15px] font-bold" title={item.text}>
                  {/* 탈퇴했거나 삭제한 지 30일이 지나 내용이 지워진 글 */}
                  {item.text || `지워진 ${kindName(item.kind)}`}
                </span>
                <span role="cell" className="text-body break-keep">
                  {item.reason}
                </span>
                <span
                  role="cell"
                  className={item.result === "removed" ? "font-extrabold" : "text-muted"}
                >
                  {RESULTS[item.result]}
                </span>
                <span role="cell" className="text-muted break-keep">
                  {item.admin}
                </span>
                <span role="cell">
                  {item.restorable && (
                    <button
                      type="button"
                      onClick={() => setAsking(item)}
                      aria-label={`"${item.text}" 복구`}
                      title="복구"
                      className="bg-surface press text-body flex size-10 items-center justify-center rounded-xl"
                    >
                      <UndoIcon />
                    </button>
                  )}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
      <AnimatePresence>
        {asking && (
          <Ask
            key="restore"
            title={`이 ${kindName(asking.kind)}을 복구할까요?`}
            confirm="복구"
            pending={restore.isPending}
            onConfirm={() => restore.mutate(asking)}
            onClose={() => setAsking(null)}
          />
        )}
      </AnimatePresence>
    </Panel>
  );
}
