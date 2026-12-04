"use client";

import { useState, type ReactNode } from "react";

/**
 * 시안에는 있지만 도착 화면을 아직 만들지 않은 버튼. 누르면 준비 중임을 알린다.
 * 모양은 className으로 받는다.
 */
export function Pending({ children, className }: { children: ReactNode; className?: string }) {
  const [clicked, setClicked] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setClicked(true)} className={className}>
        {children}
      </button>
      {clicked && (
        <p role="status" className="text-muted py-1 text-center text-[13px]">
          이 화면은 준비 중이에요.
        </p>
      )}
    </>
  );
}
