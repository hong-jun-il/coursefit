import type { Metadata } from "next";
import { LeaveScreen } from "@/features/my/LeaveScreen";

export const metadata: Metadata = { title: "탈퇴하기" };

export default function LeavePage() {
  return <LeaveScreen />;
}
