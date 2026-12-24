"use client";

import { useQuery } from "@tanstack/react-query";
import { usePathname } from "next/navigation";
import { chatApi } from "@/features/chat/api";
import { queryKeys } from "@/lib/queryKeys";
import type { ChatMe } from "@/types/chat";
import { useStudentId } from "./useStudentId";

/** 안 읽은 채팅 수와 웹소켓을 열지. 로그인하기 전(온보딩)이거나 관리자 화면이거나 아직 받지 못했으면 undefined다. */
export function useChatMe(): ChatMe | undefined {
  const pathname = usePathname();
  const signedIn = Boolean(useStudentId()) && !/^\/($|(onboarding|admin)(\/|$))/.test(pathname);
  const { data } = useQuery({
    queryKey: queryKeys.chatMe,
    queryFn: chatApi.me,
    enabled: signedIn,
    // 이것을 받지 못하면 웹소켓도 열리지 않으므로, 잠깐 끊긴 것이면 몇 번 더 해 본다
    retry: 3,
  });
  return signedIn ? data : undefined;
}
