import {
  keepPreviousData,
  useInfiniteQuery,
  useQueryClient,
  type InfiniteData,
} from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { queryKeys } from "@/lib/queryKeys";
import type { RankingScope, RankingSort, RankingView } from "@/types/seniors";
import { seniorsApi } from "./api";

/** 이어 받을 때 로딩을 보여주는 최소 시간 (ms). 금방 받아도 카드가 갑자기 불어나지 않게 한다 */
const MIN_LOADING = 600;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** 랭킹을 스무 개씩 이어 받는다. 목록 끝에 end를 달면 그곳이 보일 때 다음 것을 받는다. */
export function useRanking(scope: RankingScope, sort: RankingSort, enabled: boolean) {
  const client = useQueryClient();
  const queryKey = queryKeys.seniorRanking(scope, sort);
  const query = useInfiniteQuery({
    queryKey,
    queryFn: async ({ pageParam }) => {
      // 첫 쪽과, 이미 받은 쪽을 새로 고칠 때는 기다리지 않는다
      const pages = client.getQueryData<InfiniteData<RankingView, number>>(queryKey)?.pageParams;
      const more = pageParam > 0 && !pages?.includes(pageParam);
      const [view] = await Promise.all([
        seniorsApi.ranking(scope, sort, pageParam),
        more && wait(MIN_LOADING),
      ]);
      return view;
    },
    initialPageParam: 0,
    getNextPageParam: (last) => last.next ?? undefined,
    enabled,
    placeholderData: keepPreviousData,
  });
  const { data, error, isFetching, isFetchNextPageError, fetchNextPage } = query;
  // 받지 못했으면 저절로 다시 두드리지 않고, 화면의 단추로 다시 받는다
  const more = query.hasNextPage && !isFetchNextPageError;
  const ready = enabled && more && !isFetching;

  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!end.current || !ready) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) fetchNextPage();
    });
    observer.observe(end.current);
    return () => observer.disconnect();
  }, [ready, fetchNextPage]);

  // 이어 받는 사이에 순위가 밀리면 같은 로드맵이 두 쪽에 걸쳐 올 수 있다. 먼저 온 것만 둔다
  const items = new Map(
    data?.pages
      .flatMap((page) => page.items)
      .reverse()
      .map((item) => [item.id, item]),
  );
  return {
    view: data && {
      scope: data.pages[0].scope,
      ranked: data.pages[0].ranked,
      items: [...items.values()].reverse(),
    },
    error,
    end,
    /** 이어서 받을 것이 있는지. 목록 끝에 로딩을 둔다 */
    more,
    /** 다음 것을 받지 못했을 때 다시 받는 함수 */
    retry: isFetchNextPageError ? () => void fetchNextPage() : undefined,
  };
}
