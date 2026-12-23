import type { Metadata } from "next";
import { Suspense } from "react";
import { Spinner } from "@/components/ui";
import { ChatRoomScreen } from "@/features/chat/ChatRoomScreen";

export const metadata: Metadata = { title: "채팅" };

export default function ChatRoomPage() {
  return (
    <Suspense fallback={<Spinner />}>
      <ChatRoomScreen />
    </Suspense>
  );
}
