"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { homeApi } from "@/features/home/api";
import { queryKeys } from "@/lib/queryKeys";
import type { ProgramDetailView, ProgramFilter, ProgramsView } from "@/types/home";

/** 비교과 프로그램 목록. */
export function usePrograms(filter: ProgramFilter, enabled = true) {
  return useQuery({
    queryKey: queryKeys.programs(filter),
    queryFn: () => homeApi.programs(filter),
    enabled,
    // 보기를 바꿔도 새 목록이 올 때까지 앞의 목록을 그대로 둔다. 화면이 비었다가 다시 차지 않는다.
    placeholderData: keepPreviousData,
  });
}

/** 비교과 프로그램 한 건. */
export function useProgram(id: number, enabled = true) {
  return useQuery({
    queryKey: queryKeys.program(id),
    queryFn: () => homeApi.program(id),
    enabled: enabled && Number.isInteger(id),
    retry: false,
  });
}

type Cached = ProgramsView | ProgramDetailView;

/**
 * 프로그램을 담거나 뺀다. 서버 응답을 기다리지 않고 화면을 먼저 바꾸고, 실패하면 되돌린다.
 * 홈, 전체 목록, 상세가 같은 프로그램을 보여주므로 한 곳에서 담으면 나머지에도 반영된다.
 */
export function useSaveProgram() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, saved }: { id: number; saved: boolean }) =>
      homeApi.setProgramSaved(id, saved),
    onMutate: async ({ id, saved }) => {
      await client.cancelQueries({ queryKey: ["programs"] });
      const before = client.getQueriesData<Cached>({ queryKey: ["programs"] });
      client.setQueriesData<Cached>({ queryKey: ["programs"] }, (view) => {
        if (!view) return view;
        // 목록과 상세는 응답의 모양이 다르다
        if ("items" in view) {
          return { ...view, items: view.items.map((p) => (p.id === id ? { ...p, saved } : p)) };
        }
        return view.program.id === id ? { ...view, program: { ...view.program, saved } } : view;
      });
      return { before };
    },
    onError: (_error, _variables, context) => {
      context?.before.forEach(([key, view]) => client.setQueryData(key, view));
    },
    onSettled: () => {
      client.invalidateQueries({ queryKey: ["programs"] });
      client.invalidateQueries({ queryKey: queryKeys.roadmap });
      // 담은 포인트가 홈의 졸업요건 막대에도 나온다
      client.invalidateQueries({ queryKey: queryKeys.home });
    },
  });
}
