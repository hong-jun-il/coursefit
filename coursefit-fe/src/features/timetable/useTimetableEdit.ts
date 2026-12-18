"use client";

import { useMutation, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { errorMessage } from "@/lib/api";
import { toast } from "@/stores/toastStore";
import type { TimetableView } from "@/types/timetable";
import { timetableApi } from "./api";

/** 분반을 담고 빼는 동작. 서버가 돌려준 시간표로 화면을 바꾸고, 강의 목록의 담음·겹침 표시를 다시 받는다. */
export function useTimetableEdit(viewKey: QueryKey, term: string) {
  const client = useQueryClient();
  const done = (view: TimetableView) => {
    client.setQueryData(viewKey, view);
    client.invalidateQueries({ queryKey: ["timetable", "lectures"] });
  };
  const add = useMutation({
    mutationFn: (lectureId: number) => timetableApi.add(term, lectureId),
    onSuccess: done,
    onError: (e) => toast(errorMessage(e)),
  });
  const remove = useMutation({
    mutationFn: (lectureId: number) => timetableApi.remove(term, lectureId),
    onSuccess: done,
    onError: (e) => toast(errorMessage(e)),
  });
  return { add, remove, busy: add.isPending || remove.isPending };
}
