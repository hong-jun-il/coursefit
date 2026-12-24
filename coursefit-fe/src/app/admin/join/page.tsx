import type { Metadata } from "next";
import { JoinScreen } from "@/features/admin/JoinScreen";

export const metadata: Metadata = { title: "비밀번호 정하기" };

export default function AdminJoinPage() {
  return <JoinScreen />;
}
