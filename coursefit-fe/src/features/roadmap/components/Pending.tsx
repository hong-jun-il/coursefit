"use client";

import type { ReactNode } from "react";
import { toastSoon } from "@/stores/toastStore";

/**
 * 시안에는 있지만 도착 화면을 아직 만들지 않은 버튼. 누르면 준비 중이라는 토스트를 띄운다.
 * 모양은 className으로 받는다.
 */
export function Pending({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <button type="button" onClick={toastSoon} className={className}>
      {children}
    </button>
  );
}
