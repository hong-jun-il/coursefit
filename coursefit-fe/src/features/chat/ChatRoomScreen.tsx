"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence } from "motion/react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { backButton, SubHeader } from "@/components/layout/SubHeader";
import { Spinner } from "@/components/ui";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { BackIcon } from "@/components/ui/icons";
import { LoadError } from "@/components/ui/LoadError";
import { PopMenu } from "@/components/ui/PopMenu";
import { ReportSheet } from "@/components/ui/ReportSheet";
import { useVisit } from "@/hooks/useVisit";
import { ApiError, errorMessage } from "@/lib/api";
import { useChatStore } from "@/stores/chatStore";
import { toast } from "@/stores/toastStore";
import type { ChatMessage, ChatRoomView } from "@/types/chat";
import { chatApi } from "./api";
import { dropRoom, setBlocked } from "./cache";
import { Composer } from "./components/Composer";
import { Talk } from "./components/Talk";
import { cameFrom, labelOf } from "./partner";
import { roomIdOf, useChatRoom } from "./useChatRoom";

/** 4c-6 채팅방. 아직 아무 말도 없으면 4c-3이다. */
export function ChatRoomScreen() {
  const id = roomIdOf(useParams<{ id: string }>().id);
  const from = useSearchParams().get("from");
  const visit = useVisit();
  const room = useChatRoom(id);
  // 상대가 탈퇴하면 방이 사라진다. 받아 둔 대화가 있어도 더는 보이지 않게 한다
  const gone = room.error instanceof ApiError && room.error.status === 404;
  if (room.error && (!room.data || gone)) {
    return (
      <div className="flex flex-1 flex-col">
        <div className="contents lg:hidden">
          <SubHeader title="채팅" backHref="/my/chats" />
        </div>
        <div className="px-5 pt-6">
          <LoadError error={room.error} />
        </div>
      </div>
    );
  }
  if (!room.data || id === null) return <Spinner />;
  const { pages } = room.data;
  return (
    // 다른 방으로 옮기거나 떠났다 돌아오면 열어 둔 메뉴와 창을 닫고 맨 아래에서 다시 시작한다
    <Room
      key={`${id}-${visit}`}
      id={id}
      view={pages[0]}
      messages={pages.toReversed().flatMap((page) => page.messages)}
      backHref={cameFrom(from, pages[0].partner) ?? "/my/chats"}
      older={{
        more: room.hasNextPage,
        busy: room.isFetchingNextPage,
        failed: room.isFetchNextPageError,
        load: room.fetchNextPage,
      }}
    />
  );
}

function Room({
  id,
  view: { partner, blocked, closed },
  messages,
  backHref,
  older,
}: {
  id: number;
  view: ChatRoomView;
  /** 받아 둔 것 모두, 오래된 것부터 */
  messages: ChatMessage[];
  backHref: string;
  older: Parameters<typeof Talk>[0]["older"];
}) {
  const client = useQueryClient();
  const router = useRouter();
  const box = useRef<HTMLDivElement>(null);
  const [dialog, setDialog] = useState<"block" | "report" | "leave" | null>(null);
  const { name, full } = labelOf(partner);
  const who = partner.role === "senior" ? "선배" : "후배";

  // 화면이 보이는 동안에만 읽은 것으로 친다. 실제로 알리는 일은 웹소켓을 쥔 ChatLink가 한다
  const seen = messages.findLast((m) => !m.mine)?.id ?? 0;
  useEffect(() => {
    const { look } = useChatStore.getState();
    const update = () => look(document.visibilityState === "visible" ? { room: id, seen } : null);
    update();
    document.addEventListener("visibilitychange", update);
    return () => {
      document.removeEventListener("visibilitychange", update);
      look(null);
    };
  }, [id, seen]);

  const block = useMutation({
    mutationFn: (on: boolean) => chatApi.block(id, on),
    onSuccess: (result) => {
      setBlocked(client, id, result.blocked);
      setDialog(null);
      toast(result.blocked ? "차단했어요" : "차단을 풀었어요");
    },
    onError: (e) => toast(errorMessage(e)),
  });
  const leave = useMutation({
    mutationFn: () => chatApi.leave(id),
    onSuccess: () => {
      useChatStore.getState().forget(id);
      dropRoom(client, id);
      // 창은 닫지 않는다. 화면이 넘어가기 전에 빈 방이 잠깐 보인다
      router.replace("/my/chats");
    },
    onError: (e) => toast(errorMessage(e)),
  });

  return (
    // 하단 네브바(84px) 위를 꽉 채우고, 안에서 대화만 스크롤한다. 중간 너비에서는 위아래가 32px씩 빈 카드 안이다 (PhoneFrame)
    <div className="flex h-[calc(100dvh-84px)] flex-none flex-col sm:h-[max(760px,100dvh-148px)] lg:h-auto lg:min-h-0 lg:flex-1">
      <header className="border-surface-2 flex h-14 flex-none items-center border-b px-2 lg:h-[68px] lg:pr-3.5 lg:pl-6">
        <Link href={backHref} aria-label="뒤로" className={`${backButton} lg:hidden`}>
          <BackIcon size={22} />
        </Link>
        <div className="flex min-w-0 flex-1 flex-col gap-px lg:gap-[3px]">
          <h1 className="truncate text-base font-extrabold lg:text-lg lg:tracking-[-0.02em]">
            {name}
          </h1>
          {full && (
            <p className="text-muted line-clamp-2 text-[12.5px] break-keep lg:text-[13.5px]">
              {full}
            </p>
          )}
        </div>
        <PopMenu
          label="채팅 메뉴"
          items={[
            blocked
              ? { label: "차단 풀기", onClick: () => block.mutate(false) }
              : { label: "차단하기", onClick: () => setDialog("block") },
            { label: "신고하기", onClick: () => setDialog("report") },
            { label: "나가기", danger: true, onClick: () => setDialog("leave") },
          ]}
        />
      </header>
      <Talk box={box} room={id} messages={messages} partner={who} older={older} />
      {blocked ? (
        <Shut label="차단한 채팅이에요">
          <button
            type="button"
            onClick={() => block.mutate(false)}
            disabled={block.isPending}
            className="press bg-surface flex h-11 flex-none items-center rounded-xl px-4 text-sm font-bold disabled:opacity-60"
          >
            차단 풀기
          </button>
        </Shut>
      ) : closed ? (
        <Shut label="메시지를 보낼 수 없는 채팅이에요" />
      ) : (
        <Composer room={id} onSend={() => box.current?.scrollTo({ top: 0 })} />
      )}

      <AnimatePresence>
        {dialog === "block" && (
          <ConfirmDialog
            key="block"
            title={`이 ${who}를 차단할까요?`}
            body="서로 메시지를 보낼 수 없어요."
            confirmLabel="차단"
            pending={block.isPending}
            onConfirm={() => block.mutate(true)}
            onClose={() => setDialog(null)}
          />
        )}
        {dialog === "leave" && (
          <ConfirmDialog
            key="leave"
            title="채팅방을 나갈까요?"
            body="나눈 대화를 다시 볼 수 없어요."
            confirmLabel="나가기"
            pending={leave.isPending || leave.isSuccess}
            onConfirm={() => leave.mutate()}
            onClose={() => setDialog(null)}
          />
        )}
        {dialog === "report" && (
          <ReportSheet
            key="report"
            title={`이 ${who}를 신고할까요?`}
            report={(reason, detail) => chatApi.report(id, reason, detail)}
            onClose={() => setDialog(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

/** 보낼 수 없는 방에서 입력줄 대신 두는 줄. */
function Shut({ label, children }: { label: string; children?: React.ReactNode }) {
  return (
    <div className="border-surface-2 flex min-h-[65px] flex-none items-center justify-between gap-3 border-t px-5 py-2.5 lg:px-6">
      <p className="text-muted text-[14.5px] font-semibold">{label}</p>
      {children}
    </div>
  );
}
