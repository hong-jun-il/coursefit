"use client";

import { useQuery } from "@tanstack/react-query";
import { onboardingApi } from "@/features/onboarding/api";
import { queryKeys } from "@/lib/queryKeys";

/** 온보딩 진행 상태(갈래, 단계 목록, 지금 단계). 로그인한 뒤에만 부른다. */
export function useFlowState(enabled: boolean) {
  return useQuery({ queryKey: queryKeys.flowState, queryFn: onboardingApi.state, enabled });
}
