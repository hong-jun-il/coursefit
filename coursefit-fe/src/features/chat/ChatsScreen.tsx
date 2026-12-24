"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import type { ReactNode } from "react";
import { SubHeader } from "@/components/layout/SubHeader";
import { WideHead } from "@/components/layout/WideHead";
import { Avatar, CountBadge, Spinner } from "@/components/ui";
import { EmptyState, emptyAction } from "@/components/ui/EmptyState";
import { LoadError } from "@/components/ui/LoadError";
import { useRequireStudent } from "@/hooks/useRequireStudent";
import { queryKeys } from "@/lib/queryKeys";
import type { ChatRoomItem } from "@/types/chat";
import { cn } from "@/utils/cn";
import { lastTalkLabel } from "@/utils/date";
import { chatApi } from "./api";
import { cameFrom, labelOf } from "./partner";
import { roomIdOf, useChatRoom } from "./useChatRoom";

/**
 * 4c-4 채팅 목록과, 고른 채팅방(children)을 두는 틀 (app/(sub)/my/chats/layout.tsx).
 * 휴대폰에서는 주소에 따라 둘 중 하나만 보이고, 데스크톱에서는 왼쪽에 목록, 오른쪽에 채팅방이 함께 보인다.
 */
export function ChatsScreen({ children }: { children: ReactNode }) {
  const studentId = useRequireStudent();
  const openId = roomIdOf(useParams<{ id?: string }>().id);
  const from = useSearchParams().get("from");
  const { data, error } = useQuery({
    queryKey: queryKeys.chatRooms,
    queryFn: chatApi.rooms,
    enabled: Boolean(studentId),
  });
  // 채팅방 화면이 받는 것을 같이 쓴다. 아직 아무 말도 하지 않은 방은 목록에 없어서 상대를 여기서 안다
  const partner = useChatRoom(openId).data?.pages[0].partner;
  const senior = cameFrom(from, partner);

  const items: RowItem[] = data?.items ?? [];
  const unlisted = openId !== null && partner && !items.some((item) => item.id === openId);
  const rows = unlisted ? [{ id: openId, partner, last: null, unread: 0 }, ...items] : items;
  const empty = data !== undefined && openId === null && rows.length === 0;
  return (
    <div
      data-wide
      className={cn(
        "flex flex-1 flex-col lg:h-dvh lg:flex-none lg:gap-[18px] lg:bg-transparent lg:px-7 lg:pt-6 lg:pb-7",
        openId === null && "bg-surface sm:rounded-t-[20px]",
      )}
    >
      {openId === null && (
        <div className="contents lg:hidden">
          <SubHeader title="채팅" backHref="/my" />
        </div>
      )}
      <WideHead backHref={senior ?? "/my"} backLabel={senior ? "선배 로드맵" : "MY"} title="채팅" />
      {empty ? (
        <EmptyState title="아직 채팅이 없어요">
          <Link href="/roadmap/seniors" className={emptyAction}>
            선배 로드맵 보기
          </Link>
        </EmptyState>
      ) : (
        <div className="flex flex-1 flex-col lg:grid lg:min-h-0 lg:grid-cols-[360px_minmax(0,1fr)] lg:gap-4">
          <section
            aria-label="채팅 목록"
            className={cn(
              "flex flex-1 flex-col lg:min-h-0 lg:rounded-[20px] lg:bg-white",
              openId !== null && "hidden lg:flex",
            )}
          >
            {data ? (
              <ul className="mx-4 my-2 flex flex-col rounded-[20px] bg-white px-[18px] py-0.5 lg:m-0 lg:min-h-0 lg:flex-1 lg:gap-0.5 lg:overflow-y-auto lg:overscroll-contain lg:p-2">
                {rows.map((item) => (
                  <RoomRow key={item.id} item={item} current={item.id === openId} />
                ))}
              </ul>
            ) : error ? (
              <div className="px-5 pt-6">
                <LoadError error={error} />
              </div>
            ) : (
              // 채팅방을 열어 두었으면 그쪽에서 이미 돌고 있다
              openId === null && <Spinner />
            )}
          </section>
          <div
            className={cn(
              "flex flex-1 flex-col lg:min-h-0 lg:min-w-0 lg:overflow-hidden lg:rounded-[20px] lg:bg-white",
              openId === null && "hidden lg:flex",
            )}
          >
            {children}
          </div>
        </div>
      )}
    </div>
  );
}

/** 채팅방을 고르기 전 데스크톱의 오른쪽 칸. 휴대폰에서는 보이지 않는다. */
export function NoRoom() {
  return (
    <p className="text-muted flex flex-1 items-center justify-center text-[15px] font-semibold">
      채팅을 골라 주세요
    </p>
  );
}

/** 목록의 한 줄. 아직 아무 말도 하지 않은 방이면 last가 null이다. */
type RowItem = Omit<ChatRoomItem, "last"> & { last: ChatRoomItem["last"] | null };

function RoomRow({
  item: { id, partner, last, unread },
  current,
}: {
  item: RowItem;
  /** 데스크톱에서 오른쪽에 열려 있는 방 */
  current: boolean;
}) {
  const { name, brief } = labelOf(partner);
  return (
    <li className="group">
      <Link
        href={`/my/chats/${id}`}
        aria-current={current ? "page" : undefined}
        className={cn(
          "border-surface-2 flex min-h-[72px] items-center gap-3 border-t py-2.5 transition-[background-color,opacity] duration-200 group-first:border-t-0 active:opacity-60 lg:rounded-xl lg:border-t-0 lg:px-3",
          current ? "lg:bg-primary-soft" : "lg:hover:bg-surface/70",
        )}
      >
        <Avatar size={44} />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-[15.5px] font-bold">{name}</span>
          {/* 시안은 이름 옆에 두지만, 그러면 트랙 이름이 잘려서 채팅방의 머리말처럼 아래에 둔다 */}
          {brief && <span className="text-muted mt-[3px] text-xs break-keep">{brief}</span>}
          {last && <span className="text-muted mt-[5px] truncate text-[13.5px]">{last.text}</span>}
        </span>
        {last && (
          <span className="flex flex-none flex-col items-end gap-1.5">
            <time dateTime={last.at} className="text-muted text-xs">
              {lastTalkLabel(last.at)}
            </time>
            <CountBadge count={unread} />
          </span>
        )}
      </Link>
    </li>
  );
}
