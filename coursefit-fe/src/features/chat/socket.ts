import type { ChatEvent, ChatFrame } from "@/types/chat";

/** 서버가 웹소켓을 닫는 까닭 (coursefit-be/app/api/chat.py) */
const LOGGED_OUT = 4401;
const TOO_MUCH = 4429;

/** 이만큼마다 살아 있는지 물어본다. 오래 조용하면 중간의 프록시가 끊는다 */
const PING_MS = 25_000;
/** 물어보거나 보낸 뒤 이 안에 아무 답도 없으면 끊긴 것으로 본다 */
const ANSWER_MS = 8_000;
/** 화면으로 막 돌아왔을 때는 끊겨 있기 쉬워 더 짧게 기다린다 */
const WAKE_MS = 3_000;
const RETRY_MS = 1_000;
const RETRY_MAX_MS = 30_000;
/** 붙은 뒤 이만큼은 버텨야 잘 붙은 것으로 본다. 붙자마자 끊기기를 되풀이할 때 쉬지 않고 두드리지 않게 한다 */
const STEADY_MS = 10_000;

export type ChatSocket = {
  /** 보냈으면 true. 아직 붙지 않았으면 보내지 않고 false를 돌려준다 */
  send: (frame: ChatFrame) => boolean;
  close: () => void;
};

/**
 * 채팅 웹소켓 하나를 열어 둔다. 끊기면 스스로 다시 붙고, 붙을 때마다 onEvent에 ready가 온다.
 * 휴대폰은 화면을 끄거나 다른 앱으로 가면 말없이 끊으므로, 화면으로 돌아오면 살아 있는지부터 물어본다.
 */
export function openChatSocket({
  url,
  token,
  onEvent,
  onLoggedOut,
}: {
  url: string;
  token: string;
  onEvent: (event: ChatEvent) => void;
  /** 로그인이 풀렸다. 더는 다시 붙지 않는다 */
  onLoggedOut: () => void;
}): ChatSocket {
  let ws: WebSocket | null = null;
  /** 붙어서 로그인까지 확인한 때. 아직이면 null */
  let readyAt: number | null = null;
  let tries = 0;
  let over = false;
  let retry: number | undefined;
  let ping: number | undefined;
  let deadline: number | undefined;

  const expectAnswer = (ms: number) => {
    window.clearTimeout(deadline);
    deadline = window.setTimeout(() => drop(), ms);
  };
  const ask = (ms: number) => {
    ws?.send(JSON.stringify({ type: "ping" }));
    expectAnswer(ms);
  };

  const connect = () => {
    window.clearTimeout(retry);
    const now = new WebSocket(url);
    ws = now;
    expectAnswer(ANSWER_MS);
    // 토큰을 주소에 적으면 서버의 접속 기록에 남아서, 붙은 뒤 첫 메시지로 보낸다
    now.onopen = () => now.send(JSON.stringify({ type: "auth", token }));
    now.onmessage = (message: MessageEvent<string>) => {
      window.clearTimeout(deadline);
      const event = JSON.parse(message.data) as ChatEvent;
      if (event.type === "ready") {
        readyAt = Date.now();
        ping = window.setInterval(() => ask(ANSWER_MS), PING_MS);
      }
      onEvent(event);
    };
    now.onclose = (event) => drop(event.code);
  };

  /** 지금의 연결을 버리고, 끝난 것이 아니면 조금 뒤에 다시 붙는다. */
  const drop = (code?: number) => {
    window.clearTimeout(retry);
    window.clearTimeout(deadline);
    window.clearInterval(ping);
    if (ws) {
      // 끊긴 연결은 닫혔다는 말이 한참 뒤에 오므로 기다리지 않는다
      ws.onopen = ws.onmessage = ws.onclose = null;
      ws.close();
      ws = null;
    }
    tries = readyAt !== null && Date.now() - readyAt > STEADY_MS ? 0 : tries + 1;
    readyAt = null;
    if (over) return;
    if (code === LOGGED_OUT) {
      close();
      onLoggedOut();
      return;
    }
    // 한도에 걸려 끊겼으면 오래 쉰다. 여러 화면이 서로를 밀어내며 되풀이해서 붙지 않게 한다
    const wait =
      code === TOO_MUCH ? 2 * RETRY_MAX_MS : Math.min(RETRY_MS * 2 ** tries, RETRY_MAX_MS);
    // 서버가 다시 뜰 때 모두가 한꺼번에 붙지 않게 조금씩 어긋나게 한다
    retry = window.setTimeout(connect, wait * (0.5 + Math.random() / 2));
  };

  /** 인터넷이 돌아왔거나 화면을 다시 볼 때 */
  const wake = () => {
    if (document.visibilityState === "hidden") return;
    if (ws === null) {
      tries = 0;
      connect();
    } else if (readyAt !== null) ask(WAKE_MS);
  };

  const close = () => {
    over = true;
    window.removeEventListener("online", wake);
    document.removeEventListener("visibilitychange", wake);
    drop();
  };

  window.addEventListener("online", wake);
  document.addEventListener("visibilitychange", wake);
  // 바로 붙지 않고 한 박자 늦춘다. 열자마자 닫으면(개발 모드가 효과를 두 번 돌릴 때) 아예 붙지 않는다
  retry = window.setTimeout(connect, 0);

  return {
    send: (frame) => {
      if (ws === null || readyAt === null) return false;
      ws.send(JSON.stringify(frame));
      if (frame.type === "send") expectAnswer(ANSWER_MS);
      return true;
    },
    close,
  };
}
