import type { Metadata } from "next";
import { ConsentScreen } from "@/features/my/ConsentScreen";

export const metadata: Metadata = { title: "수집·이용 동의 내역" };

export default function ConsentPage() {
  return <ConsentScreen />;
}
