"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useStudentId } from "./useStudentId";

/** 로그인한 학번을 돌려주고, 로그인하지 않았으면 온보딩 첫 화면으로 보낸다. */
export function useRequireStudent(): string | null | undefined {
  const router = useRouter();
  const studentId = useStudentId();
  useEffect(() => {
    if (studentId === null) router.replace("/onboarding");
  }, [studentId, router]);
  return studentId;
}
