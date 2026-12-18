import type { Metadata } from "next";
import { RoadmapScreen } from "@/features/roadmap/RoadmapScreen";

export const metadata: Metadata = { title: "로드맵" };

export default function RoadmapPage() {
  return <RoadmapScreen />;
}
