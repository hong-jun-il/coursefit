import type { InfiniteData, QueryClient, QueryKey } from "@tanstack/react-query";
import { queryKeys } from "@/lib/queryKeys";
import type { ChatMe, ChatMessage, ChatRoomsView, ChatRoomView } from "@/types/chat";

/** 다시 받는다. 받는 중이던 것은 멈추고 새로 받는다. 그 응답에는 방금 온 소식이 빠져 있을 수 있다. */
export async function refresh(client: QueryClient, queryKey: QueryKey): Promise<void> {
  await client.cancelQueries({ queryKey });
  await client.invalidateQueries({ queryKey });
}

const isBusy = (client: QueryClient, queryKey: QueryKey) =>
  client.isFetching({ queryKey, exact: true }) > 0;

/** 받아 둔 것을 고친다. 마침 받는 중이면 그 응답이 고친 것을 덮어쓰므로 다시 받는다. */
function patch<T>(client: QueryClient, queryKey: QueryKey, change: (data: T) => T): void {
  const busy = isBusy(client, queryKey);
  client.setQueryData<T>(queryKey, (data) => data && change(data));
  if (busy) void refresh(client, queryKey);
}

/** 안 읽은 수를 다시 받는다. 읽어서 줄어들기만 할 때는, 이미 0이면 받지 않는다. */
function recount(client: QueryClient, onlyDown: boolean): void {
  const none = client.getQueryData<ChatMe>(queryKeys.chatMe)?.unread === 0;
  if (onlyDown && none && !isBusy(client, queryKeys.chatMe)) return;
  void refresh(client, queryKeys.chatMe);
}

/** 새 메시지를 채팅방과 목록에 넣는다. 같은 메시지가 두 번 와도 한 번만 들어간다. seen은 지금 보고 있는 방인지다. */
export function addMessage(
  client: QueryClient,
  room: number,
  message: ChatMessage,
  seen: boolean,
): void {
  patch<InfiniteData<ChatRoomView>>(client, queryKeys.chatRoom(room), (data) => {
    const [last, ...before] = data.pages;
    if (last.messages.some((m) => m.id === message.id)) return data;
    // 바로 온 답과 모두에게 보낸 것은 순서가 바뀔 수 있다
    const messages = [...last.messages, message].sort((a, b) => a.id - b.id);
    return { ...data, pages: [{ ...last, messages }, ...before] };
  });

  const listed = client.getQueryData<ChatRoomsView>(queryKeys.chatRooms);
  if (listed && !listed.items.some((item) => item.id === room)) {
    void refresh(client, queryKeys.chatRooms); // 처음 말이 오간 방이다
  } else {
    patch<ChatRoomsView>(client, queryKeys.chatRooms, ({ items }) => ({
      items: items
        .map((item) =>
          item.id === room && item.last.id < message.id
            ? { ...item, last: message, unread: message.mine || seen ? 0 : item.unread + 1 }
            : item,
        )
        .sort((a, b) => b.last.id - a.last.id),
    }));
  }
  recount(client, message.mine || seen);
}

/** 이 메시지까지 읽었다. 다른 기기에서 읽었을 때도 온다. */
export function markRead(client: QueryClient, room: number, id: number): void {
  patch<ChatRoomsView>(client, queryKeys.chatRooms, ({ items }) => ({
    items: items.map((item) =>
      item.id === room && item.last.id <= id ? { ...item, unread: 0 } : item,
    ),
  }));
  recount(client, true);
}

/** 내가 차단하거나 풀었다. 다시 받기 전에 입력줄부터 바꾼다. */
export function setBlocked(client: QueryClient, room: number, blocked: boolean): void {
  patch<InfiniteData<ChatRoomView>>(client, queryKeys.chatRoom(room), (data) => ({
    ...data,
    pages: data.pages.map((page) => ({ ...page, blocked })),
  }));
}

/** 채팅방을 나갔다. 목록에서 빼고 받아 둔 대화를 버린다. 나중에 다시 열면 빈 방이다. */
export function dropRoom(client: QueryClient, room: number): void {
  patch<ChatRoomsView>(client, queryKeys.chatRooms, ({ items }) => ({
    items: items.filter((item) => item.id !== room),
  }));
  patch<InfiniteData<ChatRoomView>>(client, queryKeys.chatRoom(room), ({ pages, pageParams }) => ({
    pages: [{ ...pages[0], messages: [], more: false }],
    pageParams: pageParams.slice(0, 1),
  }));
  recount(client, true);
}

/** 채팅방이 바뀌었다 (차단, 나가기, 상대의 탈퇴). */
export function refreshRoom(client: QueryClient, room: number): void {
  void refresh(client, queryKeys.chatRoom(room));
  void refresh(client, queryKeys.chatRooms);
  void refresh(client, queryKeys.chatMe);
}
