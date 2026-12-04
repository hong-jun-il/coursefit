"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { homeApi } from "@/features/home/api";
import { queryKeys } from "@/lib/queryKeys";
import type { NoticeCategory } from "@/types/home";

/** 학사공지 목록. 분류를 바꾸는 동안에는 앞의 목록을 그대로 보여준다. */
export function useNotices(category: NoticeCategory, query = "", enabled = true) {
  return useQuery({
    queryKey: queryKeys.notices(category, query),
    queryFn: () => homeApi.notices(category, query),
    enabled,
    placeholderData: keepPreviousData,
    staleTime: 5 * 60 * 1000, // 서버도 10분 동안 같은 목록을 돌려준다
    retry: false,
  });
}
