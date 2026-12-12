"use client";

import { useEffect, useState } from "react";

/**
 * 화면을 떠날 때마다 1씩 커지는 번호. 입력칸의 key로 주면, 다시 들어왔을 때 저장하지 않은 값이 남아 있지 않다.
 * Next.js가 떠난 화면을 없애지 않고 숨겨 두어서 state도 그대로 남기 때문에 필요하다.
 */
export function useVisit(): number {
  const [visit, setVisit] = useState(0);
  // 화면이 숨겨질 때 정리 함수가 불린다
  useEffect(() => () => setVisit((n) => n + 1), []);
  return visit;
}
