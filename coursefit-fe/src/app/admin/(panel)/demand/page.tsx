import type { Metadata } from "next";
import { Suspense } from "react";
import { DemandScreen } from "@/features/admin/demand/DemandScreen";

export const metadata: Metadata = { title: "수강 수요" };
export const instant = false; // (panel)/layout.tsx 참고

export default function DemandPage() {
  return (
    // 주소의 ? 값을 읽는 화면이라 감싼다
    <Suspense>
      <DemandScreen />
    </Suspense>
  );
}
