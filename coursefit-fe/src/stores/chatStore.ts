import { create } from "zustand";

/** 보내기를 눌렀지만 서버가 받았다는 답이 아직 없는 내 메시지 */
export type Outgoing = {
  /** 다시 보내도 같은 메시지인 것을 서버가 알 수 있게 붙이는 이름 */
  key: string;
  room: number;
  text: string;
  /** 보내기(다시 보내기)를 누른 때 */
  since: number;
  /** 보내지 못했다. 다시 보내거나 지울 수 있다 */
  failed: boolean;
};

/** 이 안에 답이 없으면 보내지 못한 것으로 본다. 그 사이에 다시 붙으면 저절로 다시 보낸다 */
const GIVE_UP_MS = 15_000;

type ChatState = {
  /** 오래된 것부터. 실제로 보내는 일은 웹소켓을 쥔 ChatLink가 한다 */
  outbox: Outgoing[];
  /** 방마다 쓰다 만 글. 선배 로드맵을 다시 보고 와도 남아 있다 */
  drafts: Record<number, string>;
  /** 지금 보고 있는 채팅방과, 거기서 본 상대의 마지막 메시지 번호 */
  viewing: { room: number; seen: number } | null;
  write: (room: number, text: string) => void;
  /** 쓰던 글을 보낸다 */
  post: (room: number, text: string) => void;
  retry: (key: string) => void;
  fail: (key: string) => void;
  /** 서버가 받았거나 학생이 지웠다 */
  remove: (key: string) => void;
  /** 나간 방에 남은 것을 버린다 */
  forget: (room: number) => void;
  look: (viewing: ChatState["viewing"]) => void;
  /** 로그아웃할 때 처음으로 되돌린다 */
  reset: () => void;
};

/** crypto.randomUUID는 https에서만 된다. 휴대폰으로 개발 서버(http)를 열어도 되게 직접 만든다 */
function newKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** 채팅방과 웹소켓이 주고받는 상태. 서버에서 받은 대화는 여기에 두지 않는다 (TanStack Query). */
export const useChatStore = create<ChatState>((set, get) => {
  const put = (message: Omit<Outgoing, "since" | "failed">) => {
    const since = Date.now();
    set(({ outbox }) => ({
      outbox: [
        ...outbox.filter((m) => m.key !== message.key),
        { ...message, since, failed: false },
      ],
    }));
    window.setTimeout(() => {
      // 그 사이에 다시 보냈으면 그때부터 새로 센다
      if (get().outbox.some((m) => m.key === message.key && m.since === since)) {
        get().fail(message.key);
      }
    }, GIVE_UP_MS);
  };
  return {
    outbox: [],
    drafts: {},
    viewing: null,
    write: (room, text) => set(({ drafts }) => ({ drafts: { ...drafts, [room]: text } })),
    post: (room, text) => {
      get().write(room, "");
      put({ key: newKey(), room, text });
    },
    retry: (key) => {
      const message = get().outbox.find((m) => m.key === key);
      if (message) put(message);
    },
    fail: (key) =>
      set(({ outbox }) => ({
        outbox: outbox.map((m) => (m.key === key ? { ...m, failed: true } : m)),
      })),
    remove: (key) => set(({ outbox }) => ({ outbox: outbox.filter((m) => m.key !== key) })),
    forget: (room) => {
      get().write(room, "");
      set(({ outbox }) => ({ outbox: outbox.filter((m) => m.room !== room) }));
    },
    look: (viewing) => set({ viewing }),
    reset: () => set({ outbox: [], drafts: {}, viewing: null }),
  };
});
