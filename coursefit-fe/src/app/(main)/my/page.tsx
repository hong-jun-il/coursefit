import type { Metadata } from "next";
import { MyScreen } from "@/features/my/MyScreen";

export const metadata: Metadata = { title: "MY" };

export default function MyPage() {
  return <MyScreen />;
}
