import type { Metadata } from "next";
import { Suspense } from "react";
import { StatsScreen } from "@/features/admin/stats/StatsScreen";

export const metadata: Metadata = { title: "학생 통계" };
export const instant = false; // (panel)/layout.tsx 참고

export default function StatsPage() {
  return (
    // 주소의 ? 값을 읽는 화면이라 감싼다
    <Suspense>
      <StatsScreen />
    </Suspense>
  );
}
