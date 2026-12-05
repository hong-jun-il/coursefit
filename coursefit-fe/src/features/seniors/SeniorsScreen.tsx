"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { FilterChips, Notice, Spinner } from "@/components/ui";
import { LANES } from "@/components/ui/Fold";
import { useRequireStudent } from "@/hooks/useRequireStudent";
import { errorMessage } from "@/lib/api";
import { queryKeys } from "@/lib/queryKeys";
import { toast, toastSoon } from "@/stores/toastStore";
import type { RankingItem, RankingScope, RankingView, SavedView } from "@/types/seniors";
import { cn } from "@/utils/cn";
import { seniorsApi } from "./api";
import {
  BookmarkIcon,
  CareerBadges,
  changeLabel,
  changeText,
  comboOf,
  headline,
  shortDate,
} from "./components/parts";

type Tab = "now" | "ranking" | "saved";
const TABS: { id: Tab; label: string }[] = [
  { id: "now", label: "이번 학기" },
  { id: "ranking", label: "랭킹" },
  { id: "saved", label: "저장함" },
];
const SCOPES: { id: RankingScope; label: string }[] = [
  { id: "all", label: "학교 전체" },
  { id: "division", label: "내 학부" },
  { id: "combo", label: "내 조합" },
];

/** 4b 랭킹 · 4e 저장함: 선배 로드맵 탭. "이번 학기"(4a)는 아직 만들지 않았다. */
export function SeniorsScreen() {
  const studentId = useRequireStudent();
  const [tab, setTab] = useState<Tab>("ranking");
  const [scope, setScope] = useState<RankingScope>("division");
  const ranking = useQuery({
    queryKey: queryKeys.seniorRanking(scope),
    queryFn: () => seniorsApi.ranking(scope),
    enabled: Boolean(studentId) && tab === "ranking",
    placeholderData: keepPreviousData,
  });
  const saved = useQuery({
    queryKey: queryKeys.seniorSaved,
    queryFn: seniorsApi.saved,
    enabled: Boolean(studentId) && tab === "saved",
  });

  const head =
    tab === "saved"
      ? {
          sub: saved.data ? `저장한 로드맵 ${saved.data.items.length}개 · 최근 저장한 순` : "",
          title: (
            <>
              저장해 둔
              <br />
              선배 로드맵
            </>
          ),
        }
      : {
          sub: ranking.data
            ? `${ranking.data.week.month}월 ${ranking.data.week.week}주차 · 저장한 횟수 기준`
            : "",
          title: "이번 주 많이 저장한 로드맵",
        };

  return (
    <div className="bg-surface flex flex-1 flex-col">
      <div className="flex flex-col gap-3.5 bg-white px-6 pt-2 sm:rounded-t-[20px]">
        <Link
          href="/roadmap"
          className="-mt-1 -mb-2.5 flex min-h-11 w-fit items-center gap-2 text-sm font-bold transition-opacity duration-150 active:opacity-60"
        >
          <span aria-hidden="true" className="text-xl font-medium">
            ‹
          </span>
          내 로드맵
        </Link>
        <div className="flex flex-col gap-1.5">
          <span className="text-muted min-h-[17px] text-sm font-semibold">{head.sub}</span>
          <h1 className="text-[23px] leading-[1.35] font-extrabold tracking-[-0.03em]">
            {head.title}
          </h1>
        </div>
        <div role="tablist" aria-label="선배 로드맵 보기" className="flex gap-[22px]">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={t.id === tab}
              onClick={() => (t.id === "now" ? toastSoon() : setTab(t.id))}
              className={cn(
                "flex h-11 items-center border-b-[2.5px] text-[15px] font-bold transition-colors duration-200",
                t.id === tab ? "border-ink text-ink" : "text-muted border-transparent",
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>
      {tab === "ranking" ? (
        <RankingTab data={ranking.data} error={ranking.error} scope={scope} onScope={setScope} />
      ) : (
        <SavedTab data={saved.data} error={saved.error} />
      )}
    </div>
  );
}

function RankingTab({
  data,
  error,
  scope,
  onScope,
}: {
  data: RankingView | undefined;
  error: Error | null;
  scope: RankingScope;
  onScope: (scope: RankingScope) => void;
}) {
  const top = data?.items.slice(0, 3) ?? [];
  const rest = data?.items.slice(3) ?? [];
  return (
    <>
      <FilterChips
        label="랭킹 범위"
        options={SCOPES}
        value={scope}
        onChange={onScope}
        className="px-4 pt-3"
      />
      <div className="flex flex-col gap-2.5 px-4 pt-2.5 pb-4">
        {error && !data && <Notice tone="danger">{errorMessage(error)}</Notice>}
        {!data && !error && <Spinner />}
        {data && data.items.length === 0 && (
          <div className="flex flex-col gap-1 rounded-[20px] bg-white px-[18px] py-5">
            <p className="text-[15px] font-bold">아직 공개된 선배 로드맵이 없어요</p>
            <p className="text-muted text-[13px] leading-normal">
              선배들이 로드맵을 공개하면 여기에 모여요.
            </p>
          </div>
        )}
        {top.map((item) => (
          <TopCard key={item.id} item={item} />
        ))}
        {rest.length > 0 && (
          <ol className="flex flex-col rounded-[20px] bg-white px-[18px] py-1">
            {rest.map((item) => (
              <RestRow key={item.id} item={item} />
            ))}
          </ol>
        )}
        {data && (
          <div className="flex min-h-14 items-center gap-2.5 rounded-[20px] bg-white px-[18px]">
            <span className="text-muted flex-1 text-sm">
              <b className="text-ink">내 로드맵</b>
              {data.me.public
                ? `${data.me.combo_rank ? ` · 내 조합 ${data.me.combo_rank}위` : ""} · 익명 공개 중`
                : " · 공개하지 않았어요"}
            </span>
            <Link
              href="/roadmap/seniors/settings"
              className="text-primary flex min-h-11 flex-none items-center text-[13px] font-bold transition-opacity duration-150 active:opacity-60"
            >
              공개 설정 ›
            </Link>
          </div>
        )}
      </div>
    </>
  );
}

function Saves({ item }: { item: RankingItem }) {
  const change = changeText(item.change);
  return (
    <span className="flex flex-none flex-col items-end gap-0.5">
      <span className="text-[13.5px] font-bold tabular-nums">저장 {item.saves}</span>
      <span className={cn("text-[11.5px] font-bold", change.className)}>
        <span aria-hidden="true">{change.text}</span>
        <span className="sr-only">{changeLabel(item.change)}</span>
      </span>
    </span>
  );
}

/** 1~3위 카드: 조합, 누구인지, 주요 활동, 나와 같은 과목 비율. */
function TopCard({ item }: { item: RankingItem }) {
  const sub = [item.cohort, ...item.lines].join(" · ");
  return (
    <Link
      href={`/roadmap/seniors/${item.id}`}
      className="flex flex-col gap-2.5 rounded-[20px] bg-white px-[18px] py-4 transition-opacity duration-150 active:opacity-70"
    >
      <span className="flex items-center gap-3">
        <span className="text-primary w-[22px] flex-none text-center text-xl font-extrabold">
          {item.rank}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
          <span className="flex items-center gap-1.5">
            <span className="min-w-0 text-base font-bold">{comboOf(item.tracks)}</span>
            {item.mine && (
              <span className="bg-primary-soft text-primary-strong flex-none rounded-md px-1.5 py-0.5 text-[11.5px] font-bold">
                내 조합
              </span>
            )}
          </span>
          <span className="text-muted text-[13px]">{sub}</span>
        </span>
        <Saves item={item} />
      </span>
      {item.activities.items.length > 0 && (
        <span className="flex min-w-0 gap-[5px]">
          {item.activities.items.map((a) => (
            <span
              key={`${a.lane}-${a.name}`}
              className={cn(
                "min-w-0 truncate rounded-lg px-[9px] py-[5px] text-[12.5px] font-semibold",
                LANES[a.lane].chip,
              )}
            >
              {a.name}
            </span>
          ))}
          {item.activities.more > 0 && (
            <span className="border-line text-muted flex-none rounded-lg border px-2 py-1 text-[12.5px] font-bold">
              +{item.activities.more}
            </span>
          )}
        </span>
      )}
      <span className="flex items-center gap-2">
        <span aria-hidden="true" className="bg-surface-2 h-1.5 flex-1 overflow-hidden rounded-full">
          <span
            className="bg-primary block h-full rounded-full"
            style={{ width: `${item.similarity}%` }}
          />
        </span>
        <span className="text-primary-strong flex-none text-[12.5px] font-bold">
          나와 과목 {item.similarity}% 같아요
        </span>
      </span>
    </Link>
  );
}

/** 4위부터의 줄. */
function RestRow({ item }: { item: RankingItem }) {
  const sub = [item.cohort, ...item.lines].join(" · ");
  return (
    <li className="group">
      <Link
        href={`/roadmap/seniors/${item.id}`}
        className="border-surface-2 flex min-h-[62px] items-center gap-3 border-t transition-opacity duration-150 group-first:border-t-0 active:opacity-70"
      >
        <span className="text-muted w-[22px] flex-none text-center text-lg font-extrabold">
          {item.rank}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-[15px] font-bold">{comboOf(item.tracks)}</span>
          <span className="text-muted text-[12.5px]">
            {sub} · 과목 {item.similarity}% 같아요
          </span>
        </span>
        <Saves item={item} />
      </Link>
    </li>
  );
}

function SavedTab({ data, error }: { data: SavedView | undefined; error: Error | null }) {
  const client = useQueryClient();
  const unsave = useMutation({
    mutationFn: (id: number) => seniorsApi.mark(id, "saved", false),
    // 누르자마자 목록에서 빼고, 실패하면 되돌린다
    onMutate: async (id) => {
      await client.cancelQueries({ queryKey: queryKeys.seniorSaved });
      const before = client.getQueryData<SavedView>(queryKeys.seniorSaved);
      client.setQueryData<SavedView>(queryKeys.seniorSaved, (view) =>
        view ? { items: view.items.filter((item) => item.id !== id) } : view,
      );
      return { before };
    },
    onError: (e, _id, context) => {
      if (context?.before) client.setQueryData(queryKeys.seniorSaved, context.before);
      toast(errorMessage(e));
    },
    onSettled: () => client.invalidateQueries({ queryKey: queryKeys.seniors }),
  });

  return (
    <div className="flex flex-col gap-2.5 px-4 pt-3 pb-4">
      {error && !data && <Notice tone="danger">{errorMessage(error)}</Notice>}
      {!data && !error && <Spinner />}
      {data && data.items.length === 0 && (
        <div className="flex flex-col gap-1 rounded-[20px] bg-white px-[18px] py-5">
          <p className="text-[15px] font-bold">저장한 로드맵이 없어요</p>
          <p className="text-muted text-[13px] leading-normal">
            선배 로드맵에서 &quot;저장&quot;을 누르면 여기에 모여요.
          </p>
        </div>
      )}
      {data?.items.map((item) => (
        <div
          key={item.id}
          className="flex items-center gap-2 rounded-[20px] bg-white py-3.5 pr-2 pl-[18px]"
        >
          <Link
            href={`/roadmap/seniors/${item.id}`}
            className="flex min-w-0 flex-1 flex-col gap-[5px] transition-opacity duration-150 active:opacity-70"
          >
            <span className="flex items-center gap-1.5">
              <span className="text-muted text-[13px] font-semibold">{item.who}</span>
              <CareerBadges card={item} />
            </span>
            <span className="text-[16.5px] font-bold">{headline(item)}</span>
            {item.lines.length > 0 && (
              <span className="text-muted text-[13px]">{comboOf(item.tracks)}</span>
            )}
            <span className="text-muted text-[12.5px]">
              <b className="text-primary-strong">나에게 없는 항목 {item.missing}개</b> ·{" "}
              {shortDate(item.saved_at)} 저장
            </span>
          </Link>
          <button
            type="button"
            onClick={() => unsave.mutate(item.id)}
            aria-label={`${headline(item)} 저장 취소`}
            className="text-primary flex size-11 flex-none items-center justify-center"
          >
            <BookmarkIcon filled />
          </button>
        </div>
      ))}
      {data && data.items.length > 0 && (
        <p className="text-muted px-2 pt-1 text-[12.5px] leading-normal">
          책갈피를 누르면 저장함에서 빠져요. 선배가 로드맵을 비공개로 바꾸면 여기서도 사라져요.
        </p>
      )}
    </div>
  );
}
