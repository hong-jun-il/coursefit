import type { Metadata } from "next";
import { Suspense } from "react";
import { Spinner } from "@/components/ui";
import { PublishScreen } from "@/features/seniors/PublishScreen";

export const metadata: Metadata = { title: "내 로드맵 공개" };

export default function PublishPage() {
  return (
    // 주소의 값(?publish=1)은 요청이 와야 알 수 있어서, 그것을 읽는 화면을 Suspense로 감싼다.
    <Suspense fallback={<Spinner />}>
      <PublishScreen />
    </Suspense>
  );
}
