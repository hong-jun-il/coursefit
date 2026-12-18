import type { Metadata } from "next";
import { WriteScreen } from "@/features/community/WriteScreen";

export const metadata: Metadata = { title: "글쓰기" };

export default function Page() {
  return <WriteScreen />;
}
