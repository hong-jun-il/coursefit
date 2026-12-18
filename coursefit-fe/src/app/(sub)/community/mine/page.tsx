import type { Metadata } from "next";
import { MineScreen } from "@/features/community/MineScreen";

export const metadata: Metadata = { title: "내 글" };

export default function Page() {
  return <MineScreen />;
}
