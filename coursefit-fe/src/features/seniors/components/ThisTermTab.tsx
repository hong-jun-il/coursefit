"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { AddButton, Notice, Spinner } from "@/components/ui";
import { LANES } from "@/components/ui/Fold";
import { errorMessage } from "@/lib/api";
import { queryKeys } from "@/lib/queryKeys";
import { useSeniorsTabStore, type TermAt } from "@/stores/seniorsTabStore";
import type { SeniorGroup, ThisTermItem, ThisTermView } from "@/types/seniors";
import { cn } from "@/utils/cn";
import { shortUnitName } from "@/utils/korean";
import { seniorsApi } from "../api";
import { useTake } from "../useTake";
import { EmptyState, emptyAction, emptySubAction } from "./EmptyState";

const keyOf = (at: TermAt) => `${at.year}-${at.term}`;

/** 4a 이번 학기: 같은 조합 선배들이 그 학기에 많이 들은 과목과 많이 한 활동. */
export function ThisTermTab({
  enabled,
  onShowRanking,
}: {
  /** 로그인한 학생이 있는지 */
  enabled: boolean;
  onShowRanking: () => void;
}) {
  const [group, setGroup] = useState<SeniorGroup>("combo");
  // 고른 학기. 고르기 전에는 서버가 지금 내 학기를 준다
  const picked = useSeniorsTabStore((state) => state.term);
  const setPicked = useSeniorsTabStore((state) => state.setTerm);
  const { data, error } = useQuery({
    queryKey: queryKeys.seniorTerm(group, picked ? keyOf(picked) : "now"),
    queryFn: () => seniorsApi.thisTerm(group, picked),
    enabled,
    placeholderData: keepPreviousData,
  });
  const { taken, busy, take, undo } = useTake();

  if (!data) {
    return (
      <div className="px-4 pt-3">
        {error ? <Notice tone="danger">{errorMessage(error)}</Notice> : <Spinner />}
      </div>
    );
  }
  if (data.count === 0) {
    return (
      <NoSeniors data={data} onSameTrack={() => setGroup("track1")} onShowRanking={onShowRanking} />
    );
  }

  const at = { year: data.year, term: data.term };
  const list = (title: string, items: ThisTermItem[]) =>
    items.length > 0 && (
      <section className="flex flex-col rounded-[20px] bg-white px-[18px] pt-3.5 pb-1.5">
        <h2 className="text-muted pb-0.5 text-[13.5px] font-bold">{title}</h2>
        <ul className="flex flex-col">
          {items.map((item) => {
            const key = `${keyOf(at)}-${item.lane}-${item.name}`;
            const done = taken[key];
            return (
              <ItemRow
                key={key}
                item={item}
                total={data.reached}
                added={Boolean(done)}
                busy={busy}
                onTake={() =>
                  take({ key, id: item.source.id, at: { ...at, index: item.source.index } })
                }
                onUndo={() => done && undo({ key, result: done })}
              />
            );
          })}
        </ul>
      </section>
    );

  return (
    <div className="flex flex-col gap-2.5 px-4 pt-3 pb-4">
      <div role="group" aria-label="견줄 학기" className="bg-line flex rounded-xl p-[3px]">
        {data.terms.map((t) => {
          const on = keyOf(t) === keyOf(picked ?? at);
          return (
            <button
              key={keyOf(t)}
              type="button"
              aria-pressed={on}
              aria-label={`${t.year}학년 ${t.term}학기`}
              onClick={() => setPicked(t)}
              className={cn(
                "h-11 flex-1 rounded-[10px] text-sm transition-colors duration-200",
                on ? "bg-white font-bold shadow-sm" : "text-muted font-semibold",
              )}
            >
              {keyOf(t)}
            </button>
          );
        })}
      </div>
      {list("많이 들은 과목", data.courses)}
      {list("많이 한 활동", data.activities)}
      {data.courses.length + data.activities.length === 0 && (
        <p className="text-muted rounded-[20px] bg-white px-[18px] py-6 text-center text-sm">
          이 학기를 보낸 선배가 아직 없어요
        </p>
      )}
      <Link href={`/roadmap/seniors/careers?group=${data.group}`} className={linkRow}>
        <span className="text-muted flex-1 text-sm">
          <b className="text-ink">
            {data.group === "combo" ? "이 조합 취업현황" : "같은 1트랙 취업현황"}
          </b>{" "}
          · 응답 선배 {data.answered}명
        </span>
        <span className="text-primary text-[13px] font-bold">보기 ›</span>
      </Link>
      <button type="button" onClick={onShowRanking} className={linkRow}>
        <span className="flex-1 text-sm font-bold">선배 로드맵 랭킹 보기</span>
        <span aria-hidden="true" className="text-muted text-base">
          ›
        </span>
      </button>
    </div>
  );
}

const linkRow =
  "flex min-h-[52px] items-center gap-2.5 rounded-2xl bg-white px-[18px] text-left transition-opacity duration-150 active:opacity-70";

/** 과목이나 활동 한 줄: 이름, 몇 명이 했는지, 내게 있는지 또는 담기. */
function ItemRow({
  item,
  total,
  added,
  busy,
  onTake,
  onUndo,
}: {
  item: ThisTermItem;
  total: number;
  added: boolean;
  busy: boolean;
  onTake: () => void;
  onUndo: () => void;
}) {
  const people = `${total}명 중 ${item.count}명`;
  return (
    <li className="border-surface-2 flex min-h-[60px] items-center gap-3 border-t py-1.5 first:border-t-0">
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-[15px] font-bold">{item.name}</span>
        <span className="text-muted text-[12.5px]">
          {item.lane === "교과" ? people : `${LANES[item.lane].label} · ${people}`}
        </span>
      </span>
      {added ? (
        <AddButton added name={item.name} disabled={busy} onClick={onUndo} />
      ) : item.have ? (
        <span className="text-success-deep flex-none text-[12.5px] font-bold">
          내 로드맵에 있어요 ✓
        </span>
      ) : (
        item.takeable && (
          <AddButton added={false} name={item.name} disabled={busy} onClick={onTake} />
        )
      )}
    </li>
  );
}

/** 4a-1: 같은 조합 선배가 없을 때. 같은 1트랙 선배가 있으면 그쪽을 먼저 권한다. */
function NoSeniors({
  data,
  onSameTrack,
  onShowRanking,
}: {
  data: ThisTermView;
  onSameTrack: () => void;
  onShowRanking: () => void;
}) {
  const track1 = data.tracks[0];
  if (data.track1_count === 0 || !track1) {
    return (
      <EmptyState
        title="아직 이 조합 선배가 없어요"
        sub="랭킹에서 다른 선배들의 로드맵을 볼 수 있어요"
      >
        <button type="button" onClick={onShowRanking} className={emptyAction}>
          랭킹 보기
        </button>
      </EmptyState>
    );
  }
  return (
    <EmptyState
      title="아직 이 조합 선배가 없어요"
      sub="같은 1트랙 선배들의 로드맵을 먼저 볼 수 있어요"
    >
      <button type="button" onClick={onSameTrack} className={emptyAction}>
        {shortUnitName(track1)} 선배 보기
      </button>
      <button type="button" onClick={onShowRanking} className={emptySubAction}>
        랭킹 보기
      </button>
    </EmptyState>
  );
}
