"use client";

import { useMutation } from "@tanstack/react-query";
import { onboardingApi } from "@/features/onboarding/api";
import { errorMessage } from "@/lib/api";
import type { FlowState, StepBody, StepId } from "@/types/onboarding";

/** 단계 제출. 보내는 동안과 다음 화면으로 넘어가는 동안 버튼을 막는다. */
export function useSubmitStep(step: StepId, onDone: (state: FlowState) => void) {
  const mutation = useMutation({
    mutationFn: (body: StepBody) => onboardingApi.submit(step, body),
    onSuccess: onDone,
  });
  return {
    submit: (body: StepBody = {}) => mutation.mutate(body),
    pending: mutation.isPending || mutation.isSuccess,
    error: mutation.error ? errorMessage(mutation.error) : null,
  };
}
