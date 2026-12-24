import type { Metadata } from "next";
import { Suspense } from "react";
import { GraduationScreen } from "@/features/admin/graduation/GraduationScreen";

export const metadata: Metadata = { title: "졸업요건" };
export const instant = false; // (panel)/layout.tsx 참고

export default function GraduationPage() {
  return (
    // 주소의 ? 값을 읽는 화면이라 감싼다
    <Suspense>
      <GraduationScreen />
    </Suspense>
  );
}
