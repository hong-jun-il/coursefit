import { Suspense } from "react";
import { Spinner } from "@/components/ui";
import { PostScreen } from "@/features/community/PostScreen";

export default function Page() {
  return (
    <Suspense fallback={<Spinner />}>
      <PostScreen />
    </Suspense>
  );
}
