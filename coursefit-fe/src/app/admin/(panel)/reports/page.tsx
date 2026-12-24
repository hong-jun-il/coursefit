import type { Metadata } from "next";
import { Suspense } from "react";
import { ReportsScreen } from "@/features/admin/reports/ReportsScreen";

export const metadata: Metadata = { title: "신고" };
export const instant = false; // (panel)/layout.tsx 참고

export default function ReportsPage() {
  return (
    // 주소의 ? 값을 읽는 화면이라 감싼다
    <Suspense>
      <ReportsScreen />
    </Suspense>
  );
}
