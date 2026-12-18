import type { Metadata } from "next";
import { Suspense } from "react";
import { Spinner } from "@/components/ui";
import { EditScreen } from "@/features/community/EditScreen";

export const metadata: Metadata = { title: "글 수정" };

export default function Page() {
  return (
    <Suspense fallback={<Spinner />}>
      <EditScreen />
    </Suspense>
  );
}
