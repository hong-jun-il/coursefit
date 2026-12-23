"use client";

import { useRef, type KeyboardEvent } from "react";
import { useIsDesktop } from "@/hooks/useIsDesktop";
import { useChatStore } from "@/stores/chatStore";

/** 서버의 한도(app/chat.py의 TEXT_MAX)와 같다. */
const TEXT_MAX = 1000;

/** 메시지 입력줄 (시안 4c-6). 글이 길어지면 다섯 줄까지 늘어난다. */
export function Composer({ room, onSend }: { room: number; onSend: () => void }) {
  const desktop = useIsDesktop();
  const text = useChatStore((state) => state.drafts[room] ?? "");
  const write = useChatStore((state) => state.write);
  const post = useChatStore((state) => state.post);
  const input = useRef<HTMLTextAreaElement>(null);

  const send = () => {
    const body = text.trim();
    if (!body) return;
    post(room, body);
    onSend();
  };
  // 데스크톱에서는 Enter로 보내고 Shift+Enter로 줄을 바꾼다. 휴대폰의 Enter는 줄바꿈이다.
  // 한글을 조합하는 중의 Enter는 글자를 마치는 것이라 보내지 않는다 (사파리는 keyCode 229로만 알 수 있다)
  const onKeyDown = (event: KeyboardEvent) => {
    const composing = event.nativeEvent.isComposing || event.keyCode === 229;
    if (!desktop || event.key !== "Enter" || event.shiftKey || composing) return;
    event.preventDefault();
    send();
  };
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        // 초점을 뗐다가 바로 되돌려, 조합하던 한글을 마친 다음에 비운다. 그대로 비우면 자판이 마지막 글자를 다시 넣을 수 있다
        const field = input.current;
        if (desktop || field === document.activeElement) {
          field?.blur();
          field?.focus({ preventScroll: true });
        }
        send();
      }}
      className="border-surface-2 flex flex-none items-end gap-2 border-t px-3 py-2.5 lg:px-4 lg:py-3"
    >
      {/* 보이지 않는 같은 글이 칸의 높이를 정한다. 글에 맞춰 스스로 늘어나는 입력칸이 없는 브라우저가 있다 */}
      <label className="bg-surface grid min-w-0 flex-1 rounded-[22px] px-4 py-2.5 text-base leading-normal">
        <span
          aria-hidden="true"
          className="invisible col-start-1 row-start-1 max-h-[120px] overflow-hidden wrap-anywhere whitespace-pre-wrap"
        >
          {text}{" "}
        </span>
        <textarea
          ref={input}
          rows={1}
          value={text}
          onChange={(event) => write(room, event.target.value)}
          onKeyDown={onKeyDown}
          maxLength={TEXT_MAX}
          autoFocus={desktop}
          aria-label="메시지"
          placeholder="메시지를 입력하세요"
          className="placeholder:text-muted col-start-1 row-start-1 h-full w-full resize-none overscroll-contain bg-transparent wrap-anywhere outline-none"
        />
      </label>
      <button
        type="submit"
        aria-label="보내기"
        disabled={!text.trim()}
        // 누를 때 입력칸의 초점을 빼앗지 않는다. 휴대폰에서 키보드가 내려가지 않게 한다
        onMouseDown={(event) => event.preventDefault()}
        className="press bg-primary disabled:bg-line-strong flex size-11 flex-none items-center justify-center rounded-full text-white"
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M5 12h13M13 6l6 6-6 6" />
        </svg>
      </button>
    </form>
  );
}
