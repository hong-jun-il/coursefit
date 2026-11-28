"use client";

import { useEffect, useRef } from "react";
import { useOnboardingHeaderStore } from "@/stores/onboardingHeaderStore";

/** 레이아웃의 헤더에 뒤로 가기 동작을 알린다. 넘기지 않으면 뒤로 가기 버튼이 숨는다. */
export function useOnboardingHeader(onBack?: () => void) {
  const setBack = useOnboardingHeaderStore((s) => s.setBack);
  // 뒤로 가기 함수는 렌더마다 새로 만들어지므로, 최신 것을 따로 들고 있다가 눌렸을 때 부른다.
  const latest = useRef(onBack);
  useEffect(() => {
    latest.current = onBack;
  });
  const hasBack = Boolean(onBack);
  useEffect(() => {
    setBack(hasBack ? () => latest.current?.() : null);
  }, [hasBack, setBack]);
}

/**
 * 단계 안에서만 쓰는 헤더로 잠시 바꾼다 (테스트 문항의 "5 / 12 · 닫기").
 * 이 동안에는 뒤로 가기 대신 닫기가 보이고, 화면을 떠나면 원래대로 돌아간다.
 */
export function useHeaderOverride(active: boolean, text = "", onClose?: () => void) {
  const setOverride = useOnboardingHeaderStore((s) => s.setOverride);
  const latest = useRef(onClose);
  useEffect(() => {
    latest.current = onClose;
  });
  const hasClose = Boolean(onClose);
  useEffect(() => {
    setOverride(active ? { text, onClose: hasClose ? () => latest.current?.() : null } : null);
    return () => setOverride(null);
  }, [active, text, hasClose, setOverride]);
}
