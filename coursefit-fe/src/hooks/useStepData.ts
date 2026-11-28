"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { onboardingApi } from "@/features/onboarding/api";
import { errorMessage } from "@/lib/api";
import { queryKeys } from "@/lib/queryKeys";
import type { StepId } from "@/types/onboarding";

/**
 * 단계 화면이 쓸 데이터. 앞 단계의 답에 따라 내용이 달라지므로 화면을 떠나면 캐시를 버리고(gcTime 0)
 * 들어올 때마다 새로 받는다. data가 없고 error도 없으면 불러오는 중이다.
 */
export function useStepData<T>(step: StepId) {
  const client = useQueryClient();
  const query = useQuery({
    queryKey: queryKeys.step(step),
    queryFn: () => onboardingApi.step<T>(step),
    gcTime: 0,
  });
  const setData = useCallback(
    (data: T) => client.setQueryData(queryKeys.step(step), data),
    [client, step],
  );
  return {
    data: query.data ?? null,
    setData,
    error: query.error ? errorMessage(query.error) : null,
  };
}
