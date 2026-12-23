import type { SeniorCard } from "@/types/seniors";

/** 채팅 상대. 이름과 학번은 오지 않는다. 선배는 공개한 카드로, 후배는 입학 연도와 트랙으로만 보인다. */
export type ChatPartner =
  | {
      role: "senior";
      /** 선배가 로드맵 공개를 껐으면 null */
      card: Pick<SeniorCard, "id" | "cohort" | "result" | "job" | "place" | "tracks"> | null;
    }
  /** cohort는 "24학번". tracks는 아직 트랙을 정하지 않았으면 비어 있다 */
  | { role: "junior"; cohort: string; tracks: string[] };

export type ChatMessage = {
  id: number;
  mine: boolean;
  text: string;
  at: string;
  /** 보낸 화면이 붙인 이름. 내가 보낸 것에만 있다 */
  key?: string;
};

export type ChatMe = {
  /** 웹소켓을 열어 둘지. 채팅방이 있거나 후배 채팅을 받는 학생만 연다 */
  live: boolean;
  /** 웹소켓 주소. null이면 화면과 같은 주소로 연다 */
  socket: string | null;
  /** 안 읽은 메시지 수 */
  unread: number;
};

export type ChatRoomItem = { id: number; partner: ChatPartner; last: ChatMessage; unread: number };

/** 최근에 말이 오간 순 */
export type ChatRoomsView = { items: ChatRoomItem[] };

export type ChatRoomView = {
  id: number;
  partner: ChatPartner;
  /** 내가 차단했는지 */
  blocked: boolean;
  /** 상대가 차단해서 보낼 수 없는지 */
  closed: boolean;
  /** 오래된 것부터 */
  messages: ChatMessage[];
  /** 더 앞의 메시지가 있는지 */
  more: boolean;
};

/** 화면이 웹소켓으로 보내는 것 */
export type ChatFrame =
  | { type: "send"; room: number; key: string; text: string }
  | { type: "read"; room: number; id: number };

/**
 * 서버가 웹소켓으로 보내는 것 (coursefit-be/app/api/chat.py).
 * ready: 붙었다. sync: 놓친 것이 있을 수 있다. room: 그 방이 바뀌었다(차단, 나가기, 탈퇴).
 */
export type ChatEvent =
  | { type: "ready" | "sync" | "pong" }
  | { type: "message"; room: number; message: ChatMessage }
  | { type: "failed"; room: number; key: string; reason: string }
  | { type: "read"; room: number; id: number }
  | { type: "room"; room: number };
