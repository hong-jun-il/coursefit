"use client";

import { useState } from "react";
import { half } from "./components/FindSheet";
import type { Block } from "./components/WeekGrid";

/**
 * 강의 찾기를 열고 닫는 상태. 휴대폰에서는 시트로, 데스크톱에서는 옆 칸으로 열린다.
 * previews는 강의 찾기에서 고르고 있는 분반이고, sheetH는 휴대폰 시트의 높이다 (시간표가 그 위의 남은 자리에 맞춰진다).
 */
export function useFinding(desktop: boolean) {
  const [finding, setFinding] = useState(false);
  const [sheetH, setSheetH] = useState(440);
  const [previews, setPreviews] = useState<Block[]>([]);
  const open = () => {
    if (!desktop) {
      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      window.scrollTo({ top: 0, behavior: still ? "auto" : "smooth" });
      setSheetH(half());
    }
    setFinding(true);
  };
  const close = () => {
    setFinding(false);
    setPreviews([]);
  };
  // 휴대폰에서 시트를 열면 시간표가 시트 위에 다 보이도록 줄어든다
  return {
    finding,
    under: finding && !desktop,
    sheetH,
    setSheetH,
    previews,
    setPreviews,
    open,
    close,
  };
}
