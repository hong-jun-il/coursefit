import { useMutation, useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { errorMessage } from "@/lib/api";
import { queryKeys } from "@/lib/queryKeys";
import { toast } from "@/stores/toastStore";
import type { RankingView } from "@/types/seniors";
import { seniorsApi } from "./api";
import { useSavedToast } from "./useSavedToast";

const RANKING = ["seniors", "ranking"];

/** 랭킹에서 로드맵을 열지 않고 바로 저장하거나 취소한다. */
export function useQuickSave() {
  const client = useQueryClient();
  const showSaved = useSavedToast();
  const mark = (id: number, on: boolean) =>
    client.setQueriesData<InfiniteData<RankingView>>({ queryKey: RANKING }, (data) =>
      data
        ? {
            ...data,
            pages: data.pages.map((page) => ({
              ...page,
              items: page.items.map((item) =>
                item.id === id && item.saved !== on
                  ? { ...item, saved: on, saves: Math.max(0, item.saves + (on ? 1 : -1)) }
                  : item,
              ),
            })),
          }
        : data,
    );
  return useMutation({
    mutationFn: ({ id, on }: { id: number; on: boolean }) => seniorsApi.save(id, on),
    scope: { id: "senior-quick-save" }, // 잇달아 누르면 누른 순서대로 보낸다
    // 누르자마자 바꾸고, 실패하면 되돌린다
    onMutate: async ({ id, on }) => {
      await client.cancelQueries({ queryKey: RANKING });
      mark(id, on);
    },
    onSuccess: (_marks, { on }) => showSaved(on),
    onError: (e, { id, on }) => {
      mark(id, !on);
      toast(errorMessage(e));
    },
    onSettled: (_marks, _error, { id }) => {
      // 누르는 사이에 순위가 바뀌면 카드가 손끝에서 움직인다. 랭킹은 다음에 열 때 다시 받는다
      client.invalidateQueries({ queryKey: RANKING, refetchType: "none" });
      client.invalidateQueries({ queryKey: queryKeys.seniorSaved });
      client.invalidateQueries({ queryKey: queryKeys.senior(id) });
    },
  });
}
