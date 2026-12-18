import type { Metadata } from "next";
import { SeniorsScreen } from "@/features/seniors/SeniorsScreen";

export const metadata: Metadata = { title: "선배 로드맵" };

export default function SeniorsPage() {
  return <SeniorsScreen />;
}
