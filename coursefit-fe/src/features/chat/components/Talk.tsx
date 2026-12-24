"use client";

import { useEffect, useRef, type RefObject } from "react";
import { useChatStore } from "@/stores/chatStore";
import type { ChatMessage } from "@/types/chat";
import { cn } from "@/utils/cn";
import { sentAtLabel } from "@/utils/date";

/** 말풍선 하나. 서버가 받은 메시지이거나, 아직 답을 기다리는 내 메시지다. */
type Line = {
  key: string;
  mine: boolean;
  text: string;
  at: string;
  state: "sent" | "waiting" | "failed";
};

/**
 * 채팅방의 대화 (시안 4c-6). 아직 아무 말도 없으면 가운데에 안내를 둔다 (4c-3).
 * 스크롤하는 칸을 거꾸로 쌓아(flex-col-reverse) 맨 아래가 기준이다. 새 메시지가 오면 저절로 아래에 붙어 있고,
 * 위에 앞의 메시지를 이어 붙여도 보던 자리가 밀리지 않는다.
 */
export function Talk({
  box,
  room,
  messages,
  partner,
  older,
}: {
  /** 스크롤하는 칸. 맨 아래가 scrollTop 0이다 */
  box: RefObject<HTMLDivElement | null>;
  room: number;
  messages: ChatMessage[];
  partner: "선배" | "후배";
  /** 더 앞의 메시지 */
  older: { more: boolean; busy: boolean; failed: boolean; load: () => unknown };
}) {
  const outbox = useChatStore((state) => state.outbox);
  const arrived = new Set(messages.map((m) => m.key));
  // 보내는 중인 것과 서버가 받은 것의 이름(key)이 같아서, 답이 와도 말풍선이 새로 그려지지 않는다
  const lines: Line[] = [
    ...messages.map(({ id, key, mine, text, at }): Line => ({
      key: key ?? String(id),
      mine,
      text,
      at,
      state: "sent",
    })),
    ...outbox
      .filter((m) => m.room === room && !arrived.has(m.key))
      .map(({ key, text, since, failed }): Line => ({
        key,
        mine: true,
        text,
        at: new Date(since).toISOString(),
        state: failed ? "failed" : "waiting",
      })),
  ];

  const { more, busy, failed, load } = older;
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!top.current || busy) return;
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && load(), {
      root: box.current,
      rootMargin: "300px 0px 0px",
    });
    observer.observe(top.current);
    return () => observer.disconnect();
  }, [box, more, busy, failed, load]);

  return (
    <div
      ref={box}
      className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto overscroll-contain"
    >
      <div
        role="log"
        aria-label="대화"
        className="flex min-h-full flex-none flex-col gap-2.5 px-4 pt-4 pb-3 lg:px-6 lg:pt-6 lg:pb-4"
      >
        {more &&
          (failed ? (
            <button
              type="button"
              onClick={() => load()}
              className="press bg-surface flex h-10 flex-none items-center self-center rounded-xl px-4 text-sm font-bold"
            >
              이전 대화 보기
            </button>
          ) : (
            <div ref={top} className="h-px flex-none" />
          ))}
        {lines.length === 0 && (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 px-5 text-center">
            <p className="text-[17px] font-extrabold">{partner}와 대화를 시작해요</p>
            <p className="text-muted text-[13.5px] leading-[1.55]">
              연락처나 개인정보는 보내지 말아 주세요.
            </p>
          </div>
        )}
        {lines.map((line, i) => (
          <Bubble key={line.key} line={line} next={lines[i + 1]} />
        ))}
      </div>
    </div>
  );
}

/** 시각은 말풍선마다 적되, 같은 사람이 같은 때에 이어서 보낸 것은 마지막에만 적는다. */
function Bubble({ line, next }: { line: Line; next: Line | undefined }) {
  const { key, mine, text, at, state } = line;
  const when = sentAtLabel(at);
  const same = next?.mine === mine && next.state !== "failed" && sentAtLabel(next.at) === when;
  return (
    <div className={cn("flex flex-col gap-1.5", mine ? "items-end" : "items-start")}>
      <p
        className={cn(
          "max-w-[78%] rounded-[18px] px-3.5 py-2.5 text-[14.5px] leading-normal wrap-anywhere whitespace-pre-wrap transition-opacity duration-200 lg:max-w-[min(78%,560px)] lg:text-[15px]",
          mine ? "bg-primary rounded-br-[4px] text-white" : "bg-surface rounded-bl-[4px]",
          state !== "sent" && "opacity-60",
        )}
      >
        {text}
      </p>
      {state === "failed" ? (
        <div className="-my-1.5 flex items-center text-[12.5px] font-bold">
          <span className="text-danger pr-1.5">보내지 못했어요</span>
          <button
            type="button"
            onClick={() => useChatStore.getState().retry(key)}
            className="text-primary-strong min-h-9 px-1.5 transition-opacity duration-150 active:opacity-60"
          >
            다시 보내기
          </button>
          <button
            type="button"
            onClick={() => useChatStore.getState().remove(key)}
            className="text-muted min-h-9 pl-1.5 transition-opacity duration-150 active:opacity-60"
          >
            지우기
          </button>
        </div>
      ) : (
        !same && (
          <time dateTime={at} className="text-hint text-[11.5px]">
            {when}
          </time>
        )
      )}
    </div>
  );
}
