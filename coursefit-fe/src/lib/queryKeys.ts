import type { StepId } from "@/types/onboarding";

/** TanStack Query 캐시 키. 한곳에 모아 두어 키가 어긋나지 않게 한다. */
export const queryKeys = {
  me: ["me"] as const,
  home: ["home"] as const,
  roadmap: ["roadmap"] as const,
  trackChange: ["roadmap", "track-change"] as const,
  programs: (filter: string) => ["programs", filter] as const,
  program: (id: number) => ["programs", "detail", id] as const,
  notices: (category: string, query: string) => ["notices", category, query] as const,
  flowState: ["onboarding", "state"] as const,
  step: (step: StepId) => ["onboarding", "step", step] as const,
};
