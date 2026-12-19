"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence } from "motion/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { BottomBar } from "@/components/layout/BottomBar";
import { Button } from "@/components/ui";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { BackIcon } from "@/components/ui/icons";
import { useIsDesktop } from "@/hooks/useIsDesktop";
import { errorMessage } from "@/lib/api";
import { queryKeys } from "@/lib/queryKeys";
import { toast } from "@/stores/toastStore";
import type { Recommended } from "@/types/timetableRecommend";
import { cn } from "@/utils/cn";
import { timetableApi } from "../api";
import { noTimeLabel, timeLine } from "../components/SectionRows";
import { toneClass, WeekGrid, type Block } from "../components/WeekGrid";
import { recommendApi } from "./api";

/** 목록의 과목 앞에 두는 색 점. 시간표 칸의 글자색과 같다 */
const DOTS = ["bg-tt1-ink", "bg-tt2-ink", "bg-tt3-ink", "bg-tt4-ink", "bg-tt5-ink"];

/**
 * 추천 결과 (시안 5i, 8f-2): 순위대로 한 장씩 넘겨 보고, 마음에 드는 것을 시간표에 담는다.
 * 담으면 그 학기 시간표가 통째로 바뀌므로, 담아 둔 강의가 있으면 먼저 묻는다.
 */
export function ResultView({ term, results }: { term: string; results: Recommended[] }) {
  const desktop = useIsDesktop();
  const router = useRouter();
  const client = useQueryClient();
  const [rank, setRank] = useState(0);
  const [asking, setAsking] = useState(false);
  const mine = useQuery({
    queryKey: queryKeys.timetableView(term),
    queryFn: () => timetableApi.view(term),
  });
  const current = results[Math.min(rank, results.length - 1)];
  const take = useMutation({
    mutationFn: () =>
      recommendApi.take(
        term,
        current.sections.map((section) => section.id),
      ),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: queryKeys.timetable });
      toast("시간표에 담았어요");
      router.push("/timetable");
    },
    onError: (e) => {
      setAsking(false);
      toast(errorMessage(e));
    },
  });

  const blocks: Block[] = current.sections.flatMap((section, index) =>
    section.times.map((time) => ({
      key: `${section.id}-${time.day}-${time.start}`,
      name: `${section.name} ${section.section}`,
      sub: time.place,
      prof: section.professor,
      day: time.day,
      start: time.start,
      end: time.end,
      tone: index,
    })),
  );
  const have = mine.data?.sections.length ?? 0;
  const onTake = () => (have > 0 ? setAsking(true) : take.mutate());
  const move = (by: number) => setRank((rank + by + results.length) % results.length);
  const arrow =
    "press flex size-10 flex-none items-center justify-center rounded-xl lg:size-12 lg:rounded-[14px]";

  return (
    <>
      <div className="flex flex-1 flex-col px-4 pb-4 lg:flex-none lg:rounded-[20px] lg:bg-white lg:py-[22px] lg:pr-6 lg:pl-3.5">
        <div className="flex items-center gap-3 px-1 pt-1 pb-3 lg:gap-4 lg:px-0 lg:pt-0 lg:pb-[18px] lg:pl-2">
          <button
            type="button"
            aria-label="이전 시간표"
            onClick={() => move(-1)}
            className={cn(arrow, "bg-surface")}
          >
            <BackIcon size={22} />
          </button>
          <span aria-live="polite" className="flex items-baseline gap-1.5">
            <span className="text-2xl font-extrabold tracking-[-0.03em] lg:text-[28px]">
              {rank + 1}위
            </span>
            <span className="text-hint text-[15px] font-semibold lg:text-base">
              / {results.length}
            </span>
          </span>
          <button
            type="button"
            aria-label="다음 시간표"
            onClick={() => move(1)}
            className={cn(arrow, "bg-primary-soft text-primary-strong")}
          >
            <BackIcon size={22} className="rotate-180" />
          </button>
        </div>
        <div className="flex flex-col gap-5 lg:grid lg:grid-cols-[minmax(0,1fr)_264px] lg:gap-7">
          <div className="flex min-w-0 flex-col">
            <WeekGrid
              blocks={blocks}
              rowH={desktop ? 73 : 56}
              fit={desktop ? "calc(100dvh - 330px)" : undefined}
            />
            {current.sections
              .filter((section) => section.times.length === 0)
              .map((section) => (
                <div
                  key={section.id}
                  className={cn(
                    "mt-2.5 flex min-h-11 items-center gap-2 rounded-xl px-3 lg:ml-2 lg:gap-2.5 lg:px-4",
                    toneClass(current.sections.indexOf(section)),
                  )}
                >
                  <span className="flex-none rounded-md bg-white/70 px-[7px] py-[3px] text-[11.5px] font-bold">
                    {noTimeLabel(section.method)}
                  </span>
                  <span className="min-w-0 flex-1 text-[13.5px] font-bold break-keep lg:text-sm">
                    {section.name} {section.section}
                  </span>
                </div>
              ))}
          </div>
          <div className="flex flex-col">
            <div className="text-hint flex justify-between px-1 pb-2.5 text-[13px] font-semibold lg:px-0 lg:pt-1">
              <span>과목 · 분반</span>
              <span>{current.credits}학점</span>
            </div>
            <ul className="flex flex-col">
              {current.sections.map((section, index) => (
                <li
                  key={section.id}
                  className="border-surface-2 flex items-start gap-3 border-t px-1 py-3.5 lg:px-0 lg:py-[15px]"
                >
                  <span
                    aria-hidden="true"
                    className={cn("mt-1 size-3 flex-none rounded", DOTS[index % DOTS.length])}
                  />
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="text-[15px] font-bold break-keep">
                      {section.name} {section.section}
                    </span>
                    <span className="text-muted flex flex-col text-[13px] leading-[1.45] font-medium">
                      <span>{section.professor}</span>
                      {section.times.length > 0 ? (
                        section.times.map((time) => (
                          <span key={`${time.day}-${time.start}`}>{timeLine(time)}</span>
                        ))
                      ) : (
                        <span>{noTimeLabel(section.method)}</span>
                      )}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
            <button
              type="button"
              disabled={take.isPending}
              onClick={onTake}
              className="press bg-primary mt-4 hidden h-12 flex-none rounded-[14px] text-[15px] font-bold text-white disabled:opacity-60 lg:mt-auto lg:block"
            >
              이 시간표 담기
            </button>
          </div>
        </div>
      </div>
      <div className="contents lg:hidden">
        <BottomBar>
          <Button variant="secondary" onClick={() => move(1)}>
            다음 시간표
          </Button>
          <Button disabled={take.isPending} onClick={onTake}>
            이 시간표 담기
          </Button>
        </BottomBar>
      </div>
      <AnimatePresence>
        {asking && (
          <ConfirmDialog
            key="replace"
            title="지금 시간표를 바꿀까요?"
            body={`담아 둔 강의 ${have}개가 이 시간표로 바뀌어요.`}
            confirmLabel="바꾸기"
            tone="primary"
            pending={take.isPending}
            onConfirm={() => take.mutate()}
            onClose={() => setAsking(false)}
          />
        )}
      </AnimatePresence>
    </>
  );
}
