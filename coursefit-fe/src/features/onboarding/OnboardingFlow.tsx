"use client";

import { useQueryClient } from "@tanstack/react-query";
import { motion } from "motion/react";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect } from "react";
import { Spinner } from "@/components/ui";
import { LoadError } from "@/components/ui/LoadError";
import { useFlowState } from "@/hooks/useFlowState";
import { useOnboardingHeader } from "@/hooks/useOnboardingHeader";
import { useStudentId } from "@/hooks/useStudentId";
import { ApiError } from "@/lib/api";
import { queryKeys } from "@/lib/queryKeys";
import type { FlowState, StepId } from "@/types/onboarding";
import { STEP_SCREENS } from "./steps";

/**
 * 온보딩 진행기. 어떤 단계가 있고 어디까지 했는지는 서버가 정하고(GET /onboarding/state),
 * 여기서는 그 상태에 맞는 화면을 꺼내 그리기만 한다. 보고 있는 단계는 ?step= 에 둔다.
 */
export function OnboardingFlow() {
  const router = useRouter();
  const params = useSearchParams();
  const client = useQueryClient();
  const studentId = useStudentId();
  const { data: state, error } = useFlowState(Boolean(studentId));

  // 로그인이나 동의가 없으면 처음 화면으로, 이미 마쳤으면 홈으로 보낸다.
  const unauthorized = error instanceof ApiError && (error.status === 401 || error.status === 403);
  useEffect(() => {
    if (studentId === null || unauthorized) router.replace("/onboarding");
    else if (state?.completed) router.replace("/home");
  }, [studentId, unauthorized, state?.completed, router]);

  const goTo = useCallback(
    (step: StepId) => router.push(`/onboarding/flow?step=${step}`),
    [router],
  );

  const handleDone = useCallback(
    (next: FlowState) => {
      client.setQueryData(queryKeys.flowState, next);
      if (next.current) goTo(next.current);
    },
    [client, goTo],
  );

  // 주소의 단계가 아직 갈 수 없는 곳이면 지금 해야 할 단계를 보여준다.
  const steps = state && !state.completed ? state.steps : [];
  const requested = params.get("step");
  const reachable = steps.filter((s, i) => s.done || steps.slice(0, i).every((p) => p.done));
  const step = reachable.find((s) => s.id === requested)?.id ?? state?.current ?? steps[0]?.id;
  const index = steps.findIndex((s) => s.id === step);
  const previous = index > 0 ? steps[index - 1].id : null;
  // 헤더는 레이아웃에 있고, 여기서는 뒤로 가기만 알려 준다.
  useOnboardingHeader(previous ? () => goTo(previous) : undefined);

  if (error && !unauthorized) {
    return (
      <div className="px-6 pt-16">
        <LoadError error={error} />
      </div>
    );
  }
  if (!state || state.completed || !step) return <Spinner />;
  const Screen = STEP_SCREENS[step];

  return (
    <motion.div
      key={step}
      className="flex flex-1 flex-col"
      initial={{ opacity: 0, x: 16 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.22, ease: "easeOut" }}
    >
      <Screen onDone={handleDone} />
    </motion.div>
  );
}
