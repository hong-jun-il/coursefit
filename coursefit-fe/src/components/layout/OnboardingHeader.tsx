"use client";

import { BackIcon } from "@/components/ui/icons";
import { useOnboardingHeaderStore } from "@/stores/onboardingHeaderStore";
import { cn } from "@/utils/cn";
import { backButton, backHeader } from "./SubHeader";

/**
 * 온보딩 상단에 고정되는 헤더. 레이아웃에 한 번만 그려져서 단계가 바뀌어도 다시 만들어지지 않는다.
 * 데스크톱에서는 위에 붙지 않고 바탕색을 따른다 (회색 바탕에서 흰 띠가 생기지 않게).
 * 누르는 칸은 44px 그대로 두고, 눈에 보이는 화살표와 닫기 글자만 본문의 양쪽 끝에 맞춘다.
 */
export function OnboardingHeader() {
  const onBack = useOnboardingHeaderStore((s) => s.onBack);
  const override = useOnboardingHeaderStore((s) => s.override);
  const showBack = onBack && !override;

  return (
    <header
      className={cn(
        backHeader,
        "lg:static lg:bg-transparent lg:px-0 lg:group-has-[[data-result]]/ob:hidden lg:group-data-[flow]/ob:mt-3",
      )}
    >
      {showBack && (
        <button
          type="button"
          onClick={onBack}
          aria-label="이전 단계로"
          className={cn(backButton, "lg:-ml-[17px]")}
        >
          <BackIcon size={22} />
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
          className="text-muted flex h-11 w-11 flex-none items-center justify-center text-[13px] font-bold lg:-mr-2.5"
        >
          닫기
        </button>
      )}
    </header>
  );
}
