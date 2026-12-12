"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { SubHeader } from "@/components/layout/SubHeader";
import { FilterChips, Notice, Spinner } from "@/components/ui";
import { useRequireStudent } from "@/hooks/useRequireStudent";
import { errorMessage } from "@/lib/api";
import { queryKeys } from "@/lib/queryKeys";
import { useRoadmapStore } from "@/stores/roadmapStore";
import { useSeniorsTabStore, type SeniorsTab } from "@/stores/seniorsTabStore";
import { toast } from "@/stores/toastStore";
import type { RankingItem, RankingScope, RankingView, SavedView } from "@/types/seniors";
import { cn } from "@/utils/cn";
import { dotDate } from "@/utils/date";
import { seniorsApi } from "./api";
import { BookmarkIcon, CareerChips, comboOf } from "./components/parts";
import { EmptyState, emptyAction } from "./components/EmptyState";
import { useQuickSave } from "./useQuickSave";
import { ThisTermTab } from "./components/ThisTermTab";

const TABS: { id: SeniorsTab; label: string }[] = [
  { id: "now", label: "이번 학기" },
  { id: "ranking", label: "랭킹" },
  { id: "saved", label: "저장함" },
];
const SCOPES: { id: RankingScope; label: string }[] = [
  { id: "all", label: "학교 전체" },
  { id: "division", label: "내 학부" },
  { id: "combo", label: "내 조합" },
];

/** 4a 이번 학기 · 4b 랭킹 · 4e 저장함: 선배 로드맵 탭. */
export function SeniorsScreen() {
  const studentId = useRequireStudent();
  const router = useRouter();
  const tab = useSeniorsTabStore((state) => state.tab);
  const setTab = useSeniorsTabStore((state) => state.setTab);
  const scope = useSeniorsTabStore((state) => state.scope);
  const setScope = useSeniorsTabStore((state) => state.setScope);
  const importing = useRoadmapStore((state) => state.importing);
  const setImporting = useRoadmapStore((state) => state.setImporting);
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
  const settings = useQuery({
    queryKey: queryKeys.shareSettings,
    queryFn: seniorsApi.settings,
    enabled: Boolean(studentId),
  });

  return (
    <div className="bg-surface flex flex-1 flex-col">
      {/* 스크롤하면 뒤로 가기 줄과 탭만 위에 남고, 그 사이의 제목 줄은 올라간다 */}
      <SubHeader
        title="내 로드맵"
        onBack={() => {
          setImporting(null);
          router.push("/roadmap");
        }}
      />
      <div className="bg-white px-6 pt-1 pb-2.5">
        <div className="flex min-h-10 items-center justify-between gap-2.5">
          <h1 className="text-[23px] font-extrabold tracking-[-0.03em]">선배 로드맵</h1>
          <PublishButton isPublic={settings.data?.public} pending={settings.isPending} />
        </div>
      </div>
      <div className="border-surface-2 sticky top-11 z-10 flex-none border-b bg-white px-6">
        <div role="tablist" aria-label="선배 로드맵 보기" className="flex gap-[22px]">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={t.id === tab}
              onClick={() => setTab(t.id)}
              className={cn(
                "box-border flex h-11 items-center border-b-[2.5px] text-[15px] font-bold transition-colors duration-200",
                t.id === tab ? "border-ink text-ink" : "text-muted border-transparent",
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>
      {importing !== null && (
        <div className="bg-primary-soft flex min-h-12 items-center gap-2.5 pr-2 pl-5">
          <p className="text-primary-deep min-w-0 flex-1 py-2 text-[13.5px] leading-[1.4] font-semibold">
            {importing}에 가져올 선배 로드맵을 골라 주세요
          </p>
          <button
            type="button"
            onClick={() => setImporting(null)}
            className="text-muted flex min-h-11 flex-none items-center px-3 text-[13.5px] font-bold transition-opacity duration-150 active:opacity-60"
          >
            취소
          </button>
        </div>
      )}
      {tab === "now" && (
        <ThisTermTab enabled={Boolean(studentId)} onShowRanking={() => setTab("ranking")} />
      )}
      {tab === "ranking" && (
        <RankingTab data={ranking.data} error={ranking.error} scope={scope} onScope={setScope} />
      )}
      {tab === "saved" && (
        <SavedTab data={saved.data} error={saved.error} onShowRanking={() => setTab("ranking")} />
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
  // 순위가 없으면(4b-3) 모두 카드로 보여준다
  const split = data?.ranked ? 3 : undefined;
  const top = data?.items.slice(0, split) ?? [];
  const rest = split ? (data?.items.slice(split) ?? []) : [];
  const empty = data?.items.length === 0;
  const save = useQuickSave();
  return (
    <>
      <FilterChips
        label="랭킹 범위"
        options={SCOPES}
        value={scope}
        onChange={onScope}
        className="px-4 pt-3"
      />
      {data && empty && <RankingEmpty scope={data.scope} onWiden={() => onScope("all")} />}
      {!empty && (
        <div className="flex flex-col gap-2.5 px-4 pt-2.5 pb-4">
          {error && !data && <Notice tone="danger">{errorMessage(error)}</Notice>}
          {!data && !error && <Spinner />}
          {top.map((item) => (
            <TopCard
              key={item.id}
              item={item}
              ranked={data?.ranked ?? true}
              onSave={(on) => save.mutate({ id: item.id, on })}
            />
          ))}
          {rest.length > 0 && (
            <ol className="flex flex-col rounded-[20px] bg-white px-[18px] py-1">
              {rest.map((item) => (
                <RestRow
                  key={item.id}
                  item={item}
                  onSave={(on) => save.mutate({ id: item.id, on })}
                />
              ))}
            </ol>
          )}
        </div>
      )}
    </>
  );
}

/** 4b-1 · 4b-2: 랭킹에 보여줄 로드맵이 없을 때. 좁은 범위면 학교 전체로 넓히게 하고, 학교 전체에도 없으면 공개를 권한다. */
function RankingEmpty({ scope, onWiden }: { scope: RankingScope; onWiden: () => void }) {
  if (scope !== "all") {
    return (
      <EmptyState
        title={
          scope === "combo"
            ? "이 조합으로 공개된 로드맵이 없어요"
            : "내 학부에 공개된 로드맵이 없어요"
        }
        sub="학교 전체로 넓히면 더 많은 선배 로드맵을 볼 수 있어요"
      >
        <button type="button" onClick={onWiden} className={emptyAction}>
          학교 전체로 넓혀 보기
        </button>
      </EmptyState>
    );
  }
  return (
    <EmptyState title="아직 공개된 로드맵이 없어요" sub="내 로드맵을 처음으로 공개해 보세요">
      <Link href="/roadmap/publish?publish=1" className={emptyAction}>
        내 로드맵 공개하기
      </Link>
    </EmptyState>
  );
}

/** 저장 수. 책갈피를 누르면 로드맵을 열지 않고 바로 저장하거나 취소한다. */
function Saves({ item, onSave }: { item: RankingItem; onSave: (on: boolean) => void }) {
  if (item.own) {
    // 내 로드맵은 저장할 수 없어서 저장된 수만 보여준다
    return (
      <span className="text-muted flex min-h-10 flex-none items-center gap-[5px] px-[11px] text-[13.5px] font-bold tabular-nums">
        <BookmarkIcon filled={false} className="size-[15px] flex-none stroke-[2.2]" />
        <span className="sr-only">저장된 수</span>
        {item.saves}
      </span>
    );
  }
  return (
    <button
      type="button"
      aria-pressed={item.saved}
      aria-label={`${comboOf(item.tracks)} ${item.cohort} 로드맵 저장, 지금 ${item.saves}번 저장됨`}
      onClick={() => onSave(!item.saved)}
      className={cn(
        // 카드 전체를 덮는 링크보다 위에 있어야 눌린다. 보이는 크기는 시안대로 두고 눌리는 곳만 넓힌다
        "relative z-[1] flex min-h-10 flex-none items-center gap-[5px] rounded-xl border-[1.5px] px-[11px] text-[13.5px] font-bold tabular-nums transition-[color,background-color,border-color,scale] duration-200 after:absolute after:-inset-1.5 active:scale-[0.96]",
        item.saved ? "border-primary bg-primary-soft text-primary-strong" : "border-line bg-white",
      )}
    >
      <BookmarkIcon
        filled={item.saved}
        className={cn(
          "size-[15px] flex-none stroke-[2.2]",
          item.saved ? "text-primary" : "text-muted",
        )}
      />
      {item.saves}
    </button>
  );
}

type RankProps = { item: RankingItem; onSave: (on: boolean) => void };

/** 카드 전체를 덮어 어디를 눌러도 로드맵이 열리게 하는 링크. 카드는 relative여야 한다. */
const cardLink = "after:absolute after:inset-0";

/** 주요 활동 한 줄: "정보처리기사 · 교내 해커톤 · 앱 개발 동아리 외 4" */
function activityLine({ items, more }: RankingItem["activities"]): string {
  return items.map((a) => a.name).join(" · ") + (more > 0 ? ` 외 ${more}` : "");
}

/** 1~3위 카드: 조합, 누구인지, 주요 활동. 순위가 없으면(4b-3) 숫자를 빼고 공개한 날을 적는다. */
function TopCard({ item, ranked, onSave }: RankProps & { ranked: boolean }) {
  const line = ranked ? activityLine(item.activities) : `${dotDate(item.published_at)} 공개`;
  return (
    <div className="relative flex items-start gap-3 rounded-[20px] bg-white px-[18px] py-4 transition-opacity duration-150 has-[a:active]:opacity-70">
      {ranked && (
        <span className="text-primary w-[22px] flex-none pt-px text-center text-xl font-extrabold">
          {item.rank}
        </span>
      )}
      <span className="flex min-w-0 flex-1 flex-col gap-2">
        <span className="flex min-w-0 items-center gap-1.5">
          <Link
            href={`/roadmap/seniors/${item.id}`}
            className={cn(cardLink, cardTitle, "after:rounded-[20px]")}
          >
            {comboOf(item.tracks)}
          </Link>
          {item.own ? <Tag>내 로드맵</Tag> : ranked && item.mine && <Tag>내 조합</Tag>}
        </span>
        <CareerChips card={item} />
        {line && <span className="text-muted truncate text-[12.5px]">{line}</span>}
      </span>
      <Saves item={item} onSave={onSave} />
    </div>
  );
}

/** 조합 이름 옆의 작은 표시: 내 로드맵, 내 조합. */
function Tag({ children }: { children: ReactNode }) {
  return (
    <span className="bg-primary-soft text-primary-strong flex-none rounded-md px-1.5 py-0.5 text-[11.5px] font-bold">
      {children}
    </span>
  );
}

const cardTitle = "min-w-0 text-base leading-[1.35] font-extrabold tracking-[-0.02em] break-keep";

/** 4위부터의 줄. */
function RestRow({ item, onSave }: RankProps) {
  const sub = [item.cohort, item.result, item.job, item.place].filter(Boolean).join(" · ");
  return (
    <li className="border-surface-2 relative flex min-h-[62px] items-center gap-3 border-t py-2 transition-opacity duration-150 first:border-t-0 has-[a:active]:opacity-70">
      <span className="text-muted w-[22px] flex-none text-center text-lg font-extrabold">
        {item.rank}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex min-w-0 items-center gap-1.5">
          <Link
            href={`/roadmap/seniors/${item.id}`}
            className={cn(cardLink, "text-[15px] leading-[1.35] font-bold break-keep")}
          >
            {comboOf(item.tracks)}
          </Link>
          {item.own && <Tag>내 로드맵</Tag>}
        </span>
        <span className="text-muted truncate text-[12.5px]">{sub}</span>
      </span>
      <Saves item={item} onSave={onSave} />
    </li>
  );
}

function SavedTab({
  data,
  error,
  onShowRanking,
}: {
  data: SavedView | undefined;
  error: Error | null;
  onShowRanking: () => void;
}) {
  const client = useQueryClient();
  const restore = useMutation({
    mutationFn: (id: number) => seniorsApi.save(id, true),
    onError: (e) => toast(errorMessage(e)),
    onSettled: () => client.invalidateQueries({ queryKey: queryKeys.seniors }),
  });
  const unsave = useMutation({
    mutationFn: (id: number) => seniorsApi.save(id, false),
    // 누르자마자 목록에서 빼고, 실패하면 되돌린다
    onMutate: async (id) => {
      await client.cancelQueries({ queryKey: queryKeys.seniorSaved });
      const before = client.getQueryData<SavedView>(queryKeys.seniorSaved);
      client.setQueryData<SavedView>(queryKeys.seniorSaved, (view) =>
        view ? { items: view.items.filter((item) => item.id !== id) } : view,
      );
      return { before };
    },
    onSuccess: (_marks, id) =>
      toast("저장함에서 뺐어요", { label: "되돌리기", onClick: () => restore.mutate(id) }),
    onError: (e, _id, context) => {
      if (context?.before) client.setQueryData(queryKeys.seniorSaved, context.before);
      toast(errorMessage(e));
    },
    onSettled: () => client.invalidateQueries({ queryKey: queryKeys.seniors }),
  });

  if (data?.items.length === 0) {
    return (
      <EmptyState title="저장한 로드맵이 없어요" sub="랭킹에서 마음에 드는 로드맵을 저장해봐요">
        <button type="button" onClick={onShowRanking} className={emptyAction}>
          랭킹 보기
        </button>
      </EmptyState>
    );
  }

  return (
    <div className="flex flex-col gap-2.5 px-4 pt-3 pb-4">
      {error && !data && <Notice tone="danger">{errorMessage(error)}</Notice>}
      {!data && !error && <Spinner />}
      {data?.items.map((item) => (
        <div
          key={item.id}
          className="flex items-start gap-2 rounded-[20px] bg-white py-4 pr-2 pl-[18px]"
        >
          <Link
            href={`/roadmap/seniors/${item.id}`}
            className="flex min-w-0 flex-1 flex-col gap-2 transition-opacity duration-150 active:opacity-70"
          >
            <span className={cardTitle}>{comboOf(item.tracks)}</span>
            <CareerChips card={item} />
            <span className="text-muted text-[12.5px]">
              <b className="text-primary-strong">담을 거리 {item.takeable}개</b> ·{" "}
              {dotDate(item.saved_at)} 저장
            </span>
          </Link>
          <button
            type="button"
            onClick={() => unsave.mutate(item.id)}
            aria-label={`${comboOf(item.tracks)} ${item.cohort} 저장 취소`}
            className="text-primary flex size-11 flex-none items-center justify-center"
          >
            <BookmarkIcon filled />
          </button>
        </div>
      ))}
    </div>
  );
}

/** 헤더의 오른쪽 버튼. 공개 중이면 초록색 "공개 중"으로 바뀐다 (시안 4b-0). 둘 다 공개 설정으로 간다. */
function PublishButton({ isPublic, pending }: { isPublic?: boolean; pending: boolean }) {
  // 아직 모를 때는 다른 버튼이 잠깐 보였다 바뀌지 않게 비워 둔다
  if (pending) return null;
  if (isPublic) {
    return (
      <Link
        href="/roadmap/publish"
        className="bg-success-soft text-success-deep flex h-10 flex-none items-center gap-[5px] rounded-xl pr-2 pl-3 text-[13.5px] font-bold transition-opacity duration-150 active:opacity-70"
      >
        <svg
          width="15"
          height="15"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <rect x="5" y="10.5" width="14" height="10" rx="2" />
          <path d="M8.5 10.5V7.5a3.5 3.5 0 0 1 6.8-1.2" />
        </svg>
        공개 중
        <span aria-hidden="true" className="text-base font-semibold">
          ›
        </span>
      </Link>
    );
  }
  return (
    <Link
      href="/roadmap/publish?publish=1"
      className="bg-primary flex h-10 flex-none items-center gap-1.5 rounded-xl px-3 text-[13.5px] font-bold text-white transition-opacity duration-150 active:opacity-80"
    >
      <svg
        width="17"
        height="17"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M12 15V4M7.5 8.5L12 4l4.5 4.5" />
        <path d="M5 13v5.5a1.5 1.5 0 0 0 1.5 1.5h11a1.5 1.5 0 0 0 1.5-1.5V13" />
      </svg>
      내 로드맵 공개
    </Link>
  );
}
