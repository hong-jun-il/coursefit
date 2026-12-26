"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "motion/react";
import { Suspense, useState, type ReactNode } from "react";
import { KeepShown } from "@/components/ui/motion";
import { Toaster } from "@/components/ui/Toaster";
import { ChatLink } from "@/features/chat/ChatLink";
import { useLoginExpired } from "@/hooks/useLoginExpired";

function LoginExpired() {
  useLoginExpired();
  return null;
}

/** 앱 전체에 서버 상태 캐시(TanStack Query)와 모션 설정을 제공한다. */
export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } },
      }),
  );
  return (
    <QueryClientProvider client={client}>
      <LoginExpired />
      {/* 기기에서 '동작 줄이기'를 켠 사용자에게는 이동 애니메이션을 끈다. */}
      <MotionConfig reducedMotion="user">
        <KeepShown>{children}</KeepShown>
        {/* 지금 주소를 읽으므로 Suspense로 감싼다 */}
        <Suspense fallback={null}>
          <ChatLink />
          <Toaster />
        </Suspense>
      </MotionConfig>
    </QueryClientProvider>
  );
}
