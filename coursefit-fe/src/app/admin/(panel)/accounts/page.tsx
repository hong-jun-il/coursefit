import type { Metadata } from "next";
import { AccountsScreen } from "@/features/admin/accounts/AccountsScreen";

export const metadata: Metadata = { title: "관리자 계정" };
export const instant = false; // (panel)/layout.tsx 참고

export default function AccountsPage() {
  return <AccountsScreen />;
}
