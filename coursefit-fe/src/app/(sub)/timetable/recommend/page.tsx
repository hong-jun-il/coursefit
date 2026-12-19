import type { Metadata } from "next";
import { Suspense } from "react";
import { Spinner } from "@/components/ui";
import { RecommendScreen } from "@/features/timetable/recommend/RecommendScreen";

export const metadata: Metadata = { title: "시간표 추천" };

export default function RecommendPage() {
  return (
    // 주소의 값(?term=2026-2)은 요청이 와야 알 수 있어서, 그것을 읽는 화면을 Suspense로 감싼다.
    <Suspense fallback={<Spinner />}>
      <RecommendScreen />
    </Suspense>
  );
}
