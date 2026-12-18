import type { Metadata } from "next";
import { TimetableScreen } from "@/features/timetable/TimetableScreen";

export const metadata: Metadata = { title: "시간표" };

export default function TimetablePage() {
  return <TimetableScreen />;
}
