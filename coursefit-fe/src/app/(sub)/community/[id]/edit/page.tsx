import { Suspense } from "react";
import { Spinner } from "@/components/ui";
import { EditScreen } from "@/features/community/EditScreen";

export default function Page() {
  return (
    <Suspense fallback={<Spinner />}>
      <EditScreen />
    </Suspense>
  );
}
