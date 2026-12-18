import type { Metadata } from "next";
import { LoginScreen } from "@/features/onboarding/LoginScreen";

export const metadata: Metadata = { title: "로그인" };

export default function OnboardingPage() {
  return <LoginScreen />;
}
