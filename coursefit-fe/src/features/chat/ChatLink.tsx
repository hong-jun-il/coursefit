"use client";

import { useQueryClient } from "@tanstack/react-query";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useEffectEvent } from "react";
import { useChatMe } from "@/hooks/useChatMe";
import { useIsDesktop } from "@/hooks/useIsDesktop";
import { useSignOut } from "@/hooks/useSignOut";
import { useStudentId } from "@/hooks/useStudentId";
import { queryKeys } from "@/lib/queryKeys";
import { useChatStore } from "@/stores/chatStore";
import { toast } from "@/stores/toastStore";
import type { ChatEvent, ChatMessage } from "@/types/chat";
import { addMessage, markRead, refresh, refreshRoom } from "./cache";
import { openChatSocket } from "./socket";

/** 백엔드가 웹소켓 주소를 따로 주지 않았을 때: 화면과 같은 주소로 열면 Next.js가 백엔드로 넘긴다. */
function sameOrigin(): string {
  const { protocol, host } = window.location;
  return `${protocol === "https:" ? "wss" : "ws"}://${host}/api/chat/ws`;
}

/**
 * 채팅 웹소켓을 쥐고 있는 곳. 아무것도 그리지 않고, 앱 전체에 한 번만 둔다 (providers.tsx).
 * 온 소식은 받아 둔 데이터(TanStack Query)에 넣고, 보낼 것은 chatStore를 보고 보낸다.
 */
export function ChatLink() {
  const client = useQueryClient();
  const router = useRouter();
  const pathname = usePathname();
  const desktop = useIsDesktop();
  const token = useStudentId();
  const me = useChatMe();

  const onMessage = useEffectEvent((room: number, message: ChatMessage) => {
    if (message.key) useChatStore.getState().remove(message.key);
    const seen = useChatStore.getState().viewing?.room === room;
    addMessage(client, room, message, seen);
    // 그 방이나 채팅 목록이 이미 보이는 화면에서는 화면이 바뀌는 것으로 알 수 있다
    const href = `/my/chats/${room}`;
    const listed = desktop ? pathname.startsWith("/my/chats") : pathname === "/my/chats";
    if (message.mine || listed || pathname === href) return;
    toast("새 채팅이 왔어요", { label: "보기", onClick: () => router.push(href) });
  });

  const signOut = useSignOut();
  const askLogin = useEffectEvent(() =>
    toast("로그인이 필요해요.", { label: "로그인", onClick: signOut }),
  );

  const live = me?.live ?? false;
  const url = me?.socket ?? null;
  useEffect(() => {
    if (!live || !token) return;
    let loggedOut = false;
    // 이번에 붙은 뒤로 보낸 것. 다시 붙으면 비워서, 답을 받지 못한 메시지를 한 번 더 보낸다
    const sent = new Set<string>();
    let read = { room: 0, id: 0 };

    const flush = () => {
      const { outbox, viewing, fail } = useChatStore.getState();
      for (const { key, room, text, failed } of outbox) {
        if (failed) sent.delete(key);
        else if (loggedOut) {
          fail(key);
          askLogin();
        } else if (!sent.has(key) && socket.send({ type: "send", room, key, text })) sent.add(key);
      }
      if (!viewing || viewing.seen === 0) return;
      const { room, seen: id } = viewing;
      if (room === read.room && id <= read.id) return;
      if (socket.send({ type: "read", room, id })) read = { room, id };
    };

    const onEvent = (event: ChatEvent) => {
      switch (event.type) {
        case "ready":
          sent.clear();
          read = { room: 0, id: 0 };
          flush();
          void refresh(client, queryKeys.chat); // 끊긴 사이에 놓친 것을 채운다
          break;
        case "sync":
          void refresh(client, queryKeys.chat);
          break;
        case "message":
          onMessage(event.room, event.message);
          break;
        case "failed":
          useChatStore.getState().fail(event.key);
          toast(event.reason);
          break;
        case "read":
          markRead(client, event.room, event.id);
          break;
        case "room":
          refreshRoom(client, event.room);
          break;
      }
    };

    const socket = openChatSocket({
      url: url ?? sameOrigin(),
      token,
      onEvent,
      onLoggedOut: () => {
        loggedOut = true;
        flush();
      },
    });
    const unsubscribe = useChatStore.subscribe(flush);
    return () => {
      unsubscribe();
      socket.close();
    };
  }, [live, url, token, client]);

  return null;
}
