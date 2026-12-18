import type { ReactNode } from "react";
import { OnboardingFrame } from "@/features/onboarding/components/OnboardingFrame";

/** 온보딩 공통 틀. 헤더와 데스크톱의 배치는 OnboardingFrame이 맡는다. */
export default function OnboardingLayout({ children }: { children: ReactNode }) {
  return <OnboardingFrame>{children}</OnboardingFrame>;
}
