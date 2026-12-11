import { Suspense } from "react";
import { Spinner } from "@/components/ui";
import { PublishScreen } from "@/features/seniors/PublishScreen";

export default function PublishPage() {
  return (
    // 주소의 값(?publish=1)은 요청이 와야 알 수 있어서, 그것을 읽는 화면을 Suspense로 감싼다.
    <Suspense fallback={<Spinner />}>
      <PublishScreen />
    </Suspense>
  );
}
