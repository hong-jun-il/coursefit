import { Suspense } from "react";
import { PhoneFrame } from "@/components/layout/PhoneFrame";
import { Spinner } from "@/components/ui";
import { OnboardingFlow } from "@/features/onboarding/OnboardingFlow";

export default function OnboardingFlowPage() {
  return (
    <PhoneFrame>
      {/* 주소의 ?step= 을 읽는 부분은 클라이언트에서만 그려지므로 Suspense로 감싼다. */}
      <Suspense fallback={<Spinner />}>
        <OnboardingFlow />
      </Suspense>
    </PhoneFrame>
  );
}
