import { api } from "@/lib/api";
import type { ChatMe, ChatRoomsView, ChatRoomView } from "@/types/chat";

/** 메시지를 보내고 받는 것과 읽은 표시는 웹소켓(socket.ts)으로 한다. */
export const chatApi = {
  me: () => api<ChatMe>("/chat/me"),
  rooms: () => api<ChatRoomsView>("/chat/rooms"),
  /** 선배 로드맵의 번호로 그 선배와의 채팅방을 연다. 이미 있으면 그 방이다 */
  open: (sharedId: number) =>
    api<{ id: number }>("/chat/rooms", { method: "POST", body: { shared_id: sharedId } }),
  /** before를 주면 그 메시지보다 앞의 것을 받는다 */
  room: (id: number, before: number | null) =>
    api<ChatRoomView>(`/chat/rooms/${id}${before === null ? "" : `?before=${before}`}`),
  leave: (id: number) => api(`/chat/rooms/${id}/leave`, { method: "POST" }),
  block: (id: number, on: boolean) =>
    api<{ blocked: boolean }>(`/chat/rooms/${id}/block`, { method: "PUT", body: { on } }),
  report: (id: number, reason: string, detail: string) =>
    api(`/chat/rooms/${id}/report`, { method: "POST", body: { reason, detail } }),
};
