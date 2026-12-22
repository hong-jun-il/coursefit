"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useSaveProgram } from "@/hooks/usePrograms";
import { errorMessage } from "@/lib/api";
import { queryKeys } from "@/lib/queryKeys";
import type { AddItemBody, RoadmapItem, RoadmapTerm } from "@/types/roadmap";
import { toast } from "@/stores/toastStore";
import { roadmapApi } from "../../api";

type NewItem = Omit<AddItemBody, "year" | "term" | "roadmap_id">;

/**
 * 이 학기에 담고 빼는 동작. 끝나면 로드맵과 담기 목록, 홈을 다시 받는다.
 * 지난 학기에는 계획이 아니라 지난 활동으로 적는다. 담지 못하면(학기 최대 학점을 넘는 등) 토스트로 알린다.
 */
export function useAddItem(roadmapId: number, term: RoadmapTerm) {
  const client = useQueryClient();
  const at = { year: term.year, term: term.term };
  const settle = {
    onSuccess: () => {
      client.invalidateQueries({ queryKey: queryKeys.home });
      // 수집해 둔 비교과를 담으면 비교과 화면의 담은 표시도 달라진다
      client.invalidateQueries({ queryKey: ["programs"] });
      // 무엇을 뺄지 목록의 차례로 알리므로, 새 목록을 받을 때까지 다시 누르지 못하게 한다 (학기 상세와 같다)
      return client.invalidateQueries({ queryKey: queryKeys.roadmap });
    },
    onError: (e: unknown) => toast(errorMessage(e)),
  };
  const adding = useMutation({
    mutationFn: ({ lane, name, activity, ...rest }: NewItem) =>
      term.state === "done"
        ? roadmapApi.addPast({ ...at, lane, name, activity })
        : roadmapApi.addItem({
            ...at,
            lane,
            name,
            activity,
            ...rest,
            roadmap_id: roadmapId,
          }),
    ...settle,
  });
  const removing = useMutation({ mutationFn: roadmapApi.removeItem, ...settle });
  const removingPast = useMutation({ mutationFn: roadmapApi.removePast, ...settle });
  const saveProgram = useSaveProgram();

  return {
    pending:
      adding.isPending || removing.isPending || removingPast.isPending || saveProgram.isPending,
    add: (item: NewItem) => adding.mutate(item),
    /** 이 학기의 계획에서 뺀다. index는 그 학기 계획 안의 순번이다. */
    remove: (index: number, name: string) =>
      removing.mutate({ ...at, index, name, roadmap_id: roadmapId }),
    /**
     * 이 학기에 들어 있는 한 줄을 뺀다. 담은 방식에 따라 빼는 곳이 다르다 (학기 상세의 빼기와 같다):
     * 비교과 목록에서 담은 것은 담기를 풀고, 지난 학기에 적은 활동은 지우고, 계획은 계획에서 뺀다.
     */
    removeItem: (item: RoadmapItem) => {
      if (item.kind === "program" && item.program_id !== undefined) {
        saveProgram.mutate({ id: item.program_id, saved: false });
      } else if (item.kind === "record" && item.record_index !== undefined) {
        removingPast.mutate({ index: item.record_index, name: item.name });
      } else if (item.plan_index !== undefined) {
        removing.mutate({ ...at, index: item.plan_index, name: item.name, roadmap_id: roadmapId });
      }
    },
  };
}

export type AddActions = ReturnType<typeof useAddItem>;
