"use client";

import { useOnboardingHeaderStore } from "@/stores/onboardingHeaderStore";

/** 온보딩 상단에 고정되는 헤더. 레이아웃에 한 번만 그려져서 단계가 바뀌어도 다시 만들어지지 않는다. */
export function OnboardingHeader() {
  const onBack = useOnboardingHeaderStore((s) => s.onBack);
  const override = useOnboardingHeaderStore((s) => s.override);
  const showBack = onBack && !override;

  return (
    <header className="sticky top-0 z-10 flex h-11 flex-none items-center bg-white px-2 sm:rounded-t-[20px]">
      {showBack && (
        <button
          type="button"
          onClick={onBack}
          aria-label="이전 단계로"
          className="text-muted flex size-11 flex-none items-center justify-center text-2xl"
        >
          ‹
        </button>
      )}
      <span className="flex-1" />
      {override?.text && (
        <span className="text-muted px-2 text-[13px] font-bold tabular-nums">{override.text}</span>
      )}
      {override?.onClose && (
        <button
          type="button"
          onClick={override.onClose}
          className="text-muted flex h-11 w-11 flex-none items-center justify-center text-[13px] font-bold"
        >
          닫기
        </button>
      )}
    </header>
  );
}
