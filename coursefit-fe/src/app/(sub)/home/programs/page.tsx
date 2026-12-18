import type { Metadata } from "next";
import { ProgramsScreen } from "@/features/home/ProgramsScreen";

export const metadata: Metadata = { title: "비교과 프로그램" };

export default function ProgramsPage() {
  return <ProgramsScreen />;
}
