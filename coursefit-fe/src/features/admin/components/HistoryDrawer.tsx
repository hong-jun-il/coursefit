"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence } from "motion/react";
import { useState } from "react";
import { Spinner } from "@/components/ui";
import { LoadError } from "@/components/ui/LoadError";
import { errorMessage } from "@/lib/api";
import { queryKeys } from "@/lib/queryKeys";
import { toast } from "@/stores/toastStore";
import type { HistoryItem } from "@/types/admin";
import { cn } from "@/utils/cn";
import { dayWord, timeLabel } from "@/utils/date";
import { Ask, Drawer } from "./Modal";
import { Empty, TextButton } from "./parts";

/** 오늘과 어제는 시각까지, 그 전은 날짜만 적는다. 처음부터 있던 기준에는 때가 없다 */
function whenOf(at: string | null): string {
  if (at === null) return "처음 기준";
  const day = dayWord(at);
  return /\d/.test(day) ? day : `${day} ${timeLabel(at)}`;
}

/** 기준을 언제 누가 어떻게 바꿨는지 보고, 그때로 되돌린다 (시안 A1-6, A2-8). */
export function HistoryDrawer({
  of,
  load,
  restore,
  nameOf,
  onRestored,
  onClose,
}: {
  /** 이 기준의 캐시 키. 되돌리면 이 키로 시작하는 것을 다시 받는다 */
  of: readonly unknown[];
  load: () => Promise<{ items: HistoryItem[] }>;
  /** 그때로 되돌린다. 볼 수만 있는 관리자에게는 없다 */
  restore?: (item: HistoryItem) => Promise<unknown>;
  /** 여러 기준의 이력을 함께 볼 때, 어느 기준인지 (예: 2024학번 이후) */
  nameOf?: (key: string) => string;
  /** 되돌리고 새 값을 다시 받은 뒤 */
  onRestored?: () => void;
  onClose: () => void;
}) {
  const client = useQueryClient();
  const [picked, setPicked] = useState<HistoryItem | null>(null);
  const history = useQuery({ queryKey: queryKeys.adminHistory(of), queryFn: load, gcTime: 0 });
  const back = useMutation({
    mutationFn: async (item: HistoryItem) => restore?.(item),
    onSuccess: async () => {
      setPicked(null);
      onClose();
      await client.invalidateQueries({ queryKey: of });
      onRestored?.();
      toast("되돌렸어요");
    },
    onError: (error) => {
      setPicked(null);
      toast(errorMessage(error));
    },
  });
  const items = history.data?.items ?? [];
  return (
    <>
      <Drawer title="변경 이력" onClose={onClose}>
        {history.isError && <LoadError error={history.error} />}
        {history.isPending && <Spinner />}
        {history.data && items.length === 0 && <Empty>변경 이력이 없어요</Empty>}
        <ol className="flex flex-col">
          {items.map((item, i) => (
            <li
              key={`${item.key} ${item.id}`}
              className="grid grid-cols-[14px_minmax(0,1fr)] gap-3.5"
            >
              <span aria-hidden="true" className="relative flex justify-center">
                <span
                  className={cn(
                    "relative z-1 mt-[5px] size-2.5 rounded-full",
                    item.current ? "bg-primary" : "border-line-strong border-2 bg-white",
                  )}
                />
                {i < items.length - 1 && (
                  <span className="bg-surface-2 absolute top-[15px] -bottom-1.5 left-1.5 w-0.5" />
                )}
              </span>
              <div className="flex min-w-0 flex-col gap-1.5 pb-[26px]">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="text-[14.5px] font-bold tabular-nums">{whenOf(item.at)}</span>
                  <span className="text-muted text-[13px]">{item.admin}</span>
                </span>
                {nameOf && <span className="text-sm font-semibold">{nameOf(item.key)}</span>}
                {item.changes.map((change) => (
                  <span
                    key={`${change.name} ${change.note}`}
                    className="text-body text-sm leading-normal break-keep tabular-nums"
                  >
                    {change.name} · {change.note}
                  </span>
                ))}
                {restore && !item.current && (
                  <TextButton className="self-start" onClick={() => setPicked(item)}>
                    이때로 되돌리기
                  </TextButton>
                )}
              </div>
            </li>
          ))}
        </ol>
      </Drawer>
      <AnimatePresence>
        {picked && (
          <Ask
            key="restore"
            title={
              picked.at === null
                ? "처음 기준으로 되돌릴까요?"
                : `${whenOf(picked.at)} 기준으로 되돌릴까요?`
            }
            confirm="되돌리기"
            pending={back.isPending}
            onConfirm={() => back.mutate(picked)}
            onClose={() => setPicked(null)}
          />
        )}
      </AnimatePresence>
    </>
  );
}
