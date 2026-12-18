import type { Metadata } from "next";
import { Suspense } from "react";
import { Spinner } from "@/components/ui";
import { SeniorDetailScreen } from "@/features/seniors/SeniorDetailScreen";

export const metadata: Metadata = { title: "선배 로드맵" };

export default function SeniorDetailPage() {
  return (
    // 주소의 로드맵 번호는 요청이 와야 알 수 있어서, 그것을 읽는 화면을 Suspense로 감싼다.
    <Suspense fallback={<Spinner />}>
      <SeniorDetailScreen />
    </Suspense>
  );
}
