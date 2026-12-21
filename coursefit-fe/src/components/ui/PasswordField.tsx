"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import { hangulToKeys, hasHangul } from "@/utils/hangulKeys";
import { TextField } from "./TextField";

/**
 * 비밀번호 칸. 비밀번호 칸에서는 컴퓨터가 자판을 영문으로 바꿔 주지만, 칸을 옮기자마자 빠르게 치면
 * 바뀌기 전에 친 글자가 한글로 들어온다. 그런 글자를 실제로 누른 영문 글자로 되돌린다.
 */
export function PasswordField({
  value,
  onChange,
  error,
  label = "비밀번호",
  hint,
  autoComplete = "current-password",
}: {
  value: string;
  onChange: (value: string) => void;
  error: string | null;
  label?: string;
  /** 이름 오른쪽에 작게 적는 조건 (예: 8자 이상) */
  hint?: string;
  /** 비밀번호 관리자가 알아보게 적는 값. 새로 정하는 칸이면 new-password */
  autoComplete?: "current-password" | "new-password";
}) {
  const [shown, setShown] = useState(false);
  /** 누른 영문 글자쇠. 한글로 들어온 글자의 대소문자를 되살릴 때만 쓴다 */
  const pressed = useRef("");

  const toKeys = (text: string) => hangulToKeys(text, pressed.current);

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    // 엔터로 바로 로그인할 때는 칸을 떠나지 않으므로 여기서 되돌린다
    if (event.key === "Enter" && !event.nativeEvent.isComposing && hasHangul(value)) {
      onChange(toKeys(value));
    }
    if (!value) pressed.current = "";
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const letter = /^Key([A-Z])$/.exec(event.code)?.[1];
    if (!letter) return;
    const upper = event.shiftKey !== event.getModifierState("CapsLock");
    pressed.current += upper ? letter : letter.toLowerCase();
  };

  return (
    <TextField
      label={label}
      hint={hint}
      type={shown ? "text" : "password"}
      autoComplete={autoComplete}
      autoCapitalize="none"
      spellCheck={false}
      value={value}
      onKeyDown={onKeyDown}
      onChange={(event) => {
        const { isComposing, data } = event.nativeEvent as InputEvent;
        // 한글을 조합하는 중에 값을 바꾸면 입력기가 꼬인다. 조합이 끝난 뒤의 입력에서 한꺼번에 되돌린다
        const composing = isComposing || hasHangul(data ?? "");
        onChange(composing ? event.target.value : toKeys(event.target.value));
      }}
      // 한글로만 치고 칸을 떠나면 여기서 되돌린다
      onBlur={(event) => {
        const keys = toKeys(event.target.value);
        if (keys !== value) onChange(keys);
      }}
      error={error}
      trailing={
        <button
          type="button"
          onClick={() => setShown(!shown)}
          aria-pressed={shown}
          className="text-hint relative flex-none px-1 text-[13px] font-semibold after:absolute after:-inset-x-2 after:-inset-y-3.5"
        >
          {shown ? "숨기기" : "보기"}
        </button>
      }
    />
  );
}
