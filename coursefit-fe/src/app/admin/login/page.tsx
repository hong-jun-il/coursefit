import type { Metadata } from "next";
import { LoginScreen } from "@/features/admin/LoginScreen";

export const metadata: Metadata = { title: "로그인" };

export default function AdminLoginPage() {
  return <LoginScreen />;
}
