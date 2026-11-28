import { create } from "zustand";

type Override = { text: string; onClose: (() => void) | null };

type OnboardingHeaderState = {
  onBack: (() => void) | null;
  /** 한 단계 안에서 헤더를 잠시 바꿀 때 (예: 테스트의 "5 / 12 · 닫기") */
  override: Override | null;
  setBack: (onBack: (() => void) | null) => void;
  setOverride: (override: Override | null) => void;
};

/**
 * 온보딩 상단 헤더의 상태. 헤더는 레이아웃에 한 번만 그려지고, 단계 화면은 이 값만 바꾼다.
 * 서버 데이터가 아니라 화면끼리 주고받는 상태라서 TanStack Query가 아닌 zustand에 둔다.
 */
export const useOnboardingHeaderStore = create<OnboardingHeaderState>((set) => ({
  onBack: null,
  override: null,
  setBack: (onBack) => set({ onBack }),
  setOverride: (override) => set({ override }),
}));
