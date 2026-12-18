import type { Metadata } from "next";
import { Suspense } from "react";
import { Spinner } from "@/components/ui";
import { CareersScreen } from "@/features/seniors/CareersScreen";

export const metadata: Metadata = { title: "취업현황" };

export default function CareersPage() {
  return (
    // 주소의 값(?group=track1)은 요청이 와야 알 수 있어서, 그것을 읽는 화면을 Suspense로 감싼다.
    <Suspense fallback={<Spinner />}>
      <CareersScreen />
    </Suspense>
  );
}
