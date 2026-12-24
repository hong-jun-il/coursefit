import { Suspense, type ReactNode } from "react";
import { Spinner } from "@/components/ui";
import { ChatsScreen } from "@/features/chat/ChatsScreen";

/** 채팅 목록과 채팅방의 틀. 데스크톱에서 방을 옮겨 다녀도 왼쪽의 목록이 그대로 있다. */
export default function ChatsLayout({ children }: { children: ReactNode }) {
  return (
    // 지금 연 채팅방의 번호를 주소에서 읽으므로 Suspense로 감싼다
    <Suspense fallback={<Spinner />}>
      <ChatsScreen>{children}</ChatsScreen>
    </Suspense>
  );
}
