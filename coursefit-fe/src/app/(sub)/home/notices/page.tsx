import type { Metadata } from "next";
import { NoticesScreen } from "@/features/home/NoticesScreen";

export const metadata: Metadata = { title: "공지사항" };

export default function NoticesPage() {
  return <NoticesScreen />;
}
