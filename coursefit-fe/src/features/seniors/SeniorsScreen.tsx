"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { SubHeader } from "@/components/layout/SubHeader";
import { FilterChips, Spinner } from "@/components/ui";
import { EmptyState, emptyAction } from "@/components/ui/EmptyState";
import { BackIcon, BookmarkIcon } from "@/components/ui/icons";
import { LoadError } from "@/components/ui/LoadError";
import { useRequireStudent } from "@/hooks/useRequireStudent";
import { useSlide } from "@/hooks/useSlide";
import { errorMessage } from "@/lib/api";
import { queryKeys } from "@/lib/queryKeys";
import { useRoadmapStore } from "@/stores/roadmapStore";
import { useSeniorsTabStore, type SeniorsTab } from "@/stores/seniorsTabStore";
import { toast } from "@/stores/toastStore";
import type { RankingItem, RankingScope, SavedView } from "@/types/seniors";
import { cn } from "@/utils/cn";
import { dotDate } from "@/utils/date";
import { seniorsApi } from "./api";
import { headOf, SeniorCardView } from "./components/parts";
import { SortMenu } from "./components/SortMenu";
import { ThisTermTab } from "./components/ThisTermTab";
import { useQuickSave } from "./useQuickSave";
import { useRanking } from "./useRanking";

const TABS: { id: SeniorsTab; label: string }[] = [
  { id: "now", label: "이번 학기" },
  { id: "ranking", label: "랭킹" },
  { id: "saved", label: "저장함" },
];
const SCOPES: { id: RankingScope; label: string }[] = [
  { id: "all", label: "학교 전체" },
  { id: "division", label: "내 학부" },
  { id: "combo", label: "내 트랙 조합" },
];

/** 카드 목록: 휴대폰은 한 줄로 쌓고, 데스크톱은 세 칸으로 놓는다 (시안 8d) */
const cardGrid =
  "flex flex-col gap-2.5 px-4 pt-2.5 pb-4 lg:grid lg:grid-cols-3 lg:items-stretch lg:gap-4 lg:p-0 [&>[role=status]]:lg:col-span-3";

/** 4a 이번 학기 · 4b 랭킹 · 4e 저장함: 선배 로드맵 탭. */
export function SeniorsScreen() {
  const studentId = useRequireStudent();
  const router = useRouter();
  const tab = useSeniorsTabStore((state) => state.tab);
  const slide = useSlide();
  const setTab = useSeniorsTabStore((state) => state.setTab);
  const importing = useRoadmapStore((state) => state.importing);
  const setImporting = useRoadmapStore((state) => state.setImporting);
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

  const back = () => {
    setImporting(null);
    router.push("/roadmap");
  };
  return (
    // 데스크톱에서는 본문 전체에 카드를 세 칸으로 놓는다 (시안 8d)
    <div
      data-wide
      className="bg-surface flex flex-1 flex-col lg:gap-[18px] lg:bg-transparent lg:px-7 lg:pt-6 lg:pb-7"
    >
      {/* 스크롤하면 뒤로 가기 줄과 탭만 위에 남고, 그 사이의 제목 줄은 올라간다 */}
      <div className="contents lg:hidden">
        <SubHeader title="내 로드맵" onBack={back} />
      </div>
      <button
        type="button"
        onClick={back}
        className="-mb-1 hidden items-center gap-1.5 self-start text-sm font-bold transition-opacity duration-150 hover:opacity-70 lg:flex"
      >
        <BackIcon size={18} />내 로드맵
      </button>
      <div className="bg-white px-6 pt-1 pb-2.5 lg:bg-transparent lg:p-0">
        <div className="flex min-h-10 items-center justify-between gap-2.5 lg:min-h-11">
          <h1 className="text-[23px] font-extrabold tracking-[-0.03em] lg:text-[26px]">
            선배 로드맵
          </h1>
          <PublishButton isPublic={settings.data?.public} pending={settings.isPending} />
        </div>
      </div>
      <div className="border-surface-2 lg:border-line sticky top-11 z-10 flex-none border-b bg-white px-6 lg:static lg:bg-transparent lg:px-0">
        <div role="tablist" aria-label="선배 로드맵 보기" className="flex gap-[22px] lg:gap-6">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={t.id === tab}
              onClick={() => setTab(t.id)}
              className={cn(
                "relative box-border flex h-11 items-center text-[15px] font-bold transition-colors duration-200",
                t.id === tab ? "text-ink" : "text-muted",
              )}
            >
              {t.label}
              {/* 고른 탭의 밑줄이 옆 탭으로 미끄러진다 */}
              {t.id === tab && (
                <span
                  ref={slide}
                  aria-hidden="true"
                  className="bg-ink absolute inset-x-0 bottom-0 h-[2.5px]"
                />
              )}
            </button>
          ))}
        </div>
      </div>
      {importing !== null && (
        <div className="bg-primary-soft flex min-h-12 items-center gap-2.5 pr-2 pl-5 lg:rounded-xl">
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
      {tab === "ranking" && <RankingTab enabled={Boolean(studentId)} />}
      {tab === "saved" && (
        <SavedTab data={saved.data} error={saved.error} onShowRanking={() => setTab("ranking")} />
      )}
    </div>
  );
}

function RankingTab({ enabled }: { enabled: boolean }) {
  const scope = useSeniorsTabStore((state) => state.scope);
  const setScope = useSeniorsTabStore((state) => state.setScope);
  const sort = useSeniorsTabStore((state) => state.sort);
  const setSort = useSeniorsTabStore((state) => state.setSort);
  const { view: data, error, end, more, retry } = useRanking(scope, sort, enabled);
  const empty = data?.items.length === 0;
  const save = useQuickSave();
  return (
    <>
      <div className="flex items-center gap-1 px-4 pt-2 lg:p-0">
        <FilterChips
          label="랭킹 범위"
          options={SCOPES}
          value={scope}
          onChange={setScope}
          className="min-w-0 flex-1 lg:gap-2 lg:[&>button]:h-[38px] lg:[&>button]:px-3.5 lg:[&>button]:text-sm lg:[&>button[aria-pressed=false]]:bg-white"
        />
        <SortMenu value={sort} onChange={setSort} />
      </div>
      {data && empty && <RankingEmpty scope={data.scope} onWiden={() => setScope("all")} />}
      {!empty && (
        <div className={cardGrid}>
          {error && !data && <LoadError error={error} />}
          {!data && !error && <Spinner />}
          {data?.items.map((item) => (
            <SeniorCardView
              key={item.id}
              card={item}
              href={`/roadmap/seniors/${item.id}`}
              // 아무도 저장하지 않아 순위를 매길 수 없으면(4b-3) 숫자 없이 공개한 날을 적는다
              rank={data.ranked ? item.rank : undefined}
              note={item.own ? "내 로드맵" : item.mine ? "내 트랙 조합" : undefined}
              aside={<Saves item={item} onSave={(on) => save.mutate({ id: item.id, on })} />}
              footer={data.ranked ? undefined : `${dotDate(item.published_at)} 공개`}
            />
          ))}
          {retry && (
            <button
              type="button"
              onClick={retry}
              className="text-muted press min-h-12 rounded-2xl bg-white text-sm font-bold lg:col-span-3"
            >
              더 보기
            </button>
          )}
        </div>
      )}
      {/* 여기가 보이면 다음 로드맵들을 받는다. 자리를 늘 차지해서 받는 동안 화면이 밀리지 않는다 */}
      {more && (
        <div ref={end} className="flex flex-none justify-center pt-3 pb-7 lg:py-4">
          <Spinner small />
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
      >
        <button type="button" onClick={onWiden} className={emptyAction}>
          학교 전체로 넓혀 보기
        </button>
      </EmptyState>
    );
  }
  return (
    <EmptyState title="아직 공개된 로드맵이 없어요">
      <Link href="/roadmap/publish?publish=1" className={emptyAction}>
        내 로드맵 공개하기
      </Link>
    </EmptyState>
  );
}

/** 저장 수. 책갈피를 누르면 로드맵을 열지 않고 바로 저장하거나 취소한다. */
function Saves({ item, onSave }: { item: RankingItem; onSave: (on: boolean) => void }) {
  const look =
    "-mt-2 -mr-2 flex h-11 flex-none items-center gap-[5px] px-2 text-[14.5px] font-bold tabular-nums";
  if (item.own) {
    // 내 로드맵은 저장할 수 없어서 저장된 수만 보여준다
    return (
      <span className={cn(look, "text-muted")}>
        <BookmarkIcon filled={false} className="size-[19px] flex-none" />
        <span className="sr-only">저장된 수</span>
        {item.saves}
      </span>
    );
  }
  const { title } = headOf(item);
  return (
    <button
      type="button"
      aria-pressed={item.saved}
      aria-label={`${title} ${item.cohort} 로드맵 저장, 지금 ${item.saves}번 저장됨`}
      onClick={() => onSave(!item.saved)}
      // 카드 전체를 덮는 링크보다 위에 있어야 눌린다
      className={cn(look, "press relative z-[1]", item.saved && "text-primary-strong")}
    >
      <BookmarkIcon
        filled={item.saved}
        className={cn("size-[19px] flex-none", item.saved && "text-primary")}
      />
      {item.saves}
    </button>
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
      <EmptyState title="저장한 로드맵이 없어요" sub="랭킹에서 참고할 로드맵을 저장해 보세요">
        <button type="button" onClick={onShowRanking} className={emptyAction}>
          랭킹 보기
        </button>
      </EmptyState>
    );
  }

  return (
    <div className={cardGrid}>
      {error && !data && <LoadError error={error} />}
      {!data && !error && <Spinner />}
      {data?.items.map((item) => (
        <SeniorCardView
          key={item.id}
          card={item}
          href={`/roadmap/seniors/${item.id}`}
          aside={
            <button
              type="button"
              onClick={() => unsave.mutate(item.id)}
              aria-label={`${headOf(item).title} ${item.cohort} 저장 취소`}
              className="text-primary relative z-[1] -mt-2 -mr-2 flex size-11 flex-none items-center justify-center"
            >
              <BookmarkIcon filled className="size-[19px]" />
            </button>
          }
          footer={
            <>
              <b className="text-primary-strong">담을 거리 {item.takeable}개</b> ·{" "}
              {dotDate(item.saved_at)} 저장
            </>
          }
        />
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
        className="bg-success-soft text-success-deep press flex h-10 flex-none items-center gap-[5px] rounded-xl pr-2 pl-3 text-[13.5px] font-bold lg:h-11 lg:pr-3 lg:pl-4 lg:text-[14.5px]"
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
      className="bg-primary press flex h-10 flex-none items-center gap-1.5 rounded-xl px-3 text-[13.5px] font-bold text-white lg:h-11 lg:px-[18px] lg:text-[14.5px]"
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
