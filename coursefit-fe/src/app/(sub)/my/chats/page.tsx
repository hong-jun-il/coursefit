import type { Metadata } from "next";
import { NoRoom } from "@/features/chat/ChatsScreen";

export const metadata: Metadata = { title: "채팅" };

/** 목록은 layout.tsx에 있다. 여기는 데스크톱에서 채팅방이 열릴 오른쪽 칸이다. */
export default function ChatsPage() {
  return <NoRoom />;
}
