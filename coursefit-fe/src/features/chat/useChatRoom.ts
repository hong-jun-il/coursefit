"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import { useStudentId } from "@/hooks/useStudentId";
import { queryKeys } from "@/lib/queryKeys";
import { chatApi } from "./api";

/** 주소의 [id]를 채팅방 번호로 바꾼다. 번호가 아니면 null이다. */
export function roomIdOf(param: string | undefined): number | null {
  const id = Number(param);
  return Number.isInteger(id) && id > 0 ? id : null;
}

/** 채팅방 하나. 첫 쪽이 가장 새 메시지이고, 다음 쪽으로 갈수록 앞의 메시지다. 새 메시지는 웹소켓으로 온다. */
export function useChatRoom(id: number | null) {
  const studentId = useStudentId();
  return useInfiniteQuery({
    queryKey: queryKeys.chatRoom(id ?? 0),
    queryFn: ({ pageParam }) => chatApi.room(id ?? 0, pageParam),
    initialPageParam: null as number | null,
    getNextPageParam: (page) => (page.more ? page.messages[0].id : null),
    enabled: Boolean(studentId) && id !== null,
  });
}
