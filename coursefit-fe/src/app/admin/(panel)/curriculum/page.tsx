import type { Metadata } from "next";
import { Suspense } from "react";
import { CurriculumScreen } from "@/features/admin/curriculum/CurriculumScreen";

export const metadata: Metadata = { title: "교육과정" };
export const instant = false; // (panel)/layout.tsx 참고

export default function CurriculumPage() {
  return (
    // 주소의 ? 값을 읽는 화면이라 감싼다
    <Suspense>
      <CurriculumScreen />
    </Suspense>
  );
}
