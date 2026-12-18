import type { Metadata } from "next";
import { Suspense } from "react";
import { Spinner } from "@/components/ui";
import { PostScreen } from "@/features/community/PostScreen";

export const metadata: Metadata = { title: "글" };

export default function Page() {
  return (
    <Suspense fallback={<Spinner />}>
      <PostScreen />
    </Suspense>
  );
}
