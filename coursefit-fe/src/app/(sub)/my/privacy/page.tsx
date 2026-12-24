import type { Metadata } from "next";
import { PrivacyScreen } from "@/features/my/PrivacyScreen";

export const metadata: Metadata = { title: "개인정보 처리방침" };

export default function PrivacyPage() {
  return <PrivacyScreen />;
}
