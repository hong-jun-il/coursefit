import type { StepId } from "@/types/onboarding";

/** TanStack Query 캐시 키. 한곳에 모아 두어 키가 어긋나지 않게 한다. */
export const queryKeys = {
  mockStudents: ["auth", "mock-students"] as const,
  me: ["me"] as const,
  flowState: ["onboarding", "state"] as const,
  step: (step: StepId) => ["onboarding", "step", step] as const,
};
