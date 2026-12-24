import type { Metadata } from "next";
import { JobsScreen } from "@/features/admin/jobs/JobsScreen";

export const metadata: Metadata = { title: "자동 작업" };
export const instant = false; // (panel)/layout.tsx 참고

export default function JobsPage() {
  return <JobsScreen />;
}
