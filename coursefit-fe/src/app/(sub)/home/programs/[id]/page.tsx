import type { Metadata } from "next";
import { Suspense } from "react";
import { Spinner } from "@/components/ui";
import { ProgramDetailScreen } from "@/features/home/ProgramDetailScreen";

export const metadata: Metadata = { title: "비교과 프로그램" };

export default function ProgramDetailPage() {
  return (
    // 주소의 프로그램 번호는 요청이 와야 알 수 있어서, 그것을 읽는 화면을 Suspense로 감싼다.
    <Suspense fallback={<Spinner />}>
      <ProgramDetailScreen />
    </Suspense>
  );
}
