import type { Metadata } from "next";
import { TrackChangeScreen } from "@/features/roadmap/TrackChangeScreen";

export const metadata: Metadata = { title: "트랙 바꿔보기" };

export default function TrackChangePage() {
  return <TrackChangeScreen />;
}
