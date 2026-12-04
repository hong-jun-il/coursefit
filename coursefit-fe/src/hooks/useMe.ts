"use client";

import { useQuery } from "@tanstack/react-query";
import { myApi } from "@/features/my/api";
import { queryKeys } from "@/lib/queryKeys";
import { useRequireStudent } from "./useRequireStudent";

/** 로그인한 학생의 기본 정보와 동의 여부. 로그인하지 않았으면 온보딩으로 보낸다. */
export function useMe() {
  const studentId = useRequireStudent();
  return useQuery({
    queryKey: queryKeys.me,
    queryFn: myApi.view,
    enabled: Boolean(studentId),
    retry: false,
  });
}
