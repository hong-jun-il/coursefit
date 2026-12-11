import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { homeApi } from "@/features/home/api";
import { roadmapApi } from "@/features/roadmap/api";
import { errorMessage } from "@/lib/api";
import { queryKeys } from "@/lib/queryKeys";
import { toast } from "@/stores/toastStore";
import type { TakeResult } from "@/types/seniors";
import { seniorsApi } from "./api";

type TakeInput = {
  /** 이 화면에서 항목을 가리키는 이름 */
  key: string;
  /** 선배 로드맵 번호 */
  id: number;
  at: { year: number; term: number; index: number };
};

/** 선배 항목을 내 로드맵에 담고 되돌린다. taken은 이 화면에서 담은 항목과 되돌릴 값이다. */
export function useTake() {
  const client = useQueryClient();
  const [taken, setTaken] = useState<Record<string, TakeResult>>({});
  const refresh = () => {
    client.invalidateQueries({ queryKey: queryKeys.seniors });
    client.invalidateQueries({ queryKey: queryKeys.roadmap });
    client.invalidateQueries({ queryKey: queryKeys.home });
  };

  const undo = useMutation({
    mutationFn: async ({ result }: { key: string; result: TakeResult }) => {
      if ("program_id" in result.undo) await homeApi.setProgramSaved(result.undo.program_id, false);
      else await roadmapApi.removeItem(result.undo);
    },
    onSuccess: (_done, { key }) => {
      setTaken((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
      refresh();
    },
    onError: (e) => toast(errorMessage(e)),
  });

  const take = useMutation({
    mutationFn: ({ id, at }: TakeInput) => seniorsApi.take(id, at),
    onSuccess: (result, { key }) => {
      setTaken((prev) => ({ ...prev, [key]: result }));
      refresh();
    },
    onError: (e) => toast(errorMessage(e)),
  });

  return { taken, busy: take.isPending || undo.isPending, take: take.mutate, undo: undo.mutate };
}
