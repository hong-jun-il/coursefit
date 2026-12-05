import type { ReactNode } from "react";
import { OnboardingHeader } from "@/components/layout/OnboardingHeader";

/** 온보딩 공통 틀. 헤더는 여기에 한 번만 두고, 아래 내용만 단계마다 바뀐다. 화면 틀은 최상위 레이아웃에 있다. */
export default function OnboardingLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <OnboardingHeader />
      {children}
    </>
  );
}
