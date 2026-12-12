"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useId, useState, type ReactNode } from "react";
import { BottomSheet, SheetTitle } from "@/components/ui/BottomSheet";
import { useDebounced } from "@/hooks/useDebounced";
import { useStudentId } from "@/hooks/useStudentId";
import { errorMessage } from "@/lib/api";
import { queryKeys } from "@/lib/queryKeys";
import { toast } from "@/stores/toastStore";
import type { CommunityMe, NicknameProblem } from "@/types/community";
import { cn } from "@/utils/cn";
import { communityApi } from "../api";

export const NICKNAME_MAX = 10;

const PROBLEM: Record<NicknameProblem, string> = {
  short: "2자 이상 써주세요",
  long: "10자까지 쓸 수 있어요",
  chars: "한글, 영문, 숫자만 쓸 수 있어요",
  reserved: "이 닉네임은 쓸 수 없어요",
  taken: "이미 다른 사람이 쓰고 있어요",
};

/** 내 닉네임. 아직 정하지 않았으면 nickname이 비어 있다. */
export function useCommunityMe() {
  const studentId = useStudentId();
  return useQuery({
    queryKey: queryKeys.communityMe,
    queryFn: communityApi.me,
    enabled: Boolean(studentId),
  });
}

/** 닉네임 입력칸 아래에 보일 안내. */
export type NicknameCheck = { kind: "idle" } | { kind: "ok" } | { kind: "bad"; message: string };

/**
 * 입력하는 동안 쓸 수 있는 닉네임인지 서버에 묻는다. 글자를 멈추면 묻고, 묻는 동안은 아무것도 보이지 않는다.
 * current(지금 내 닉네임)와 같으면 묻지 않는다.
 */
export function useNicknameCheck(value: string, current: string | null = null): NicknameCheck {
  const name = value.trim();
  const settled = useDebounced(name, 300);
  const ask = name !== "" && name !== current;
  const { data } = useQuery({
    queryKey: queryKeys.communityNickname(settled),
    queryFn: () => communityApi.checkNickname(settled),
    enabled: ask && settled === name,
    staleTime: 10_000,
  });
  if (!ask || settled !== name || !data) return { kind: "idle" };
  return data.problem ? { kind: "bad", message: PROBLEM[data.problem] } : { kind: "ok" };
}

/** 닉네임을 정한 뒤 화면 곳곳의 이름이 바뀌도록 캐시를 고친다. */
export function useSaveNickname(onSaved: (me: CommunityMe) => void) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: communityApi.setNickname,
    onSuccess: (me) => {
      client.setQueryData(queryKeys.communityMe, me);
      // 이미 쓴 글과 댓글에도 새 닉네임이 보이게 다시 받는다
      void client.invalidateQueries({
        queryKey: queryKeys.community,
        predicate: (q) => q.queryKey[1] !== "me" && q.queryKey[1] !== "nickname",
      });
      onSaved(me);
    },
  });
}

function OkIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="flex-none"
    >
      <circle cx="12" cy="12" r="9" className="fill-primary-strong" />
      <path
        d="M8 12.3l2.7 2.7L16 9.7"
        stroke="#fff"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function BadIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="flex-none"
    >
      <circle cx="12" cy="12" r="9" className="fill-danger" />
      <path d="M12 7.5v5.5" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="12" cy="16.3" r="1.3" fill="#fff" />
    </svg>
  );
}

/** 닉네임 입력칸과 그 아래의 안내 (6c-2, 6c-4, 6f, 6f-1). */
export function NicknameField({
  value,
  onChange,
  check,
  label,
  large = false,
}: {
  value: string;
  onChange: (value: string) => void;
  check: NicknameCheck;
  /** 이름표. 글쓰기에서는 뒤에 "· 처음 한 번만 정해요"를 붙인다 */
  label: ReactNode;
  /** 시트에서는 조금 크게 그린다 */
  large?: boolean;
}) {
  const id = useId();
  const messageId = `${id}-message`;
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-muted text-sm font-semibold">
        {label}
      </label>
      <div
        className={cn(
          "flex items-center gap-2 border-2 bg-white transition-colors duration-200",
          large ? "h-[52px] rounded-[14px] px-4" : "h-12 rounded-xl px-3.5",
          check.kind === "bad" ? "border-danger" : "border-line-strong focus-within:border-primary",
        )}
      >
        <input
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          maxLength={NICKNAME_MAX}
          autoComplete="off"
          aria-invalid={check.kind === "bad"}
          aria-describedby={messageId}
          className="min-w-0 flex-1 bg-transparent text-[15.5px] font-semibold outline-none"
        />
        <span className="text-muted flex-none text-[12.5px]">
          {value.length}/{NICKNAME_MAX}
        </span>
      </div>
      <span
        id={messageId}
        aria-live="polite"
        className={cn(
          "flex items-center gap-[5px] text-[13px] font-semibold",
          check.kind === "bad" ? "text-danger" : "text-primary-strong",
          check.kind === "idle" && "hidden",
        )}
      >
        {check.kind === "ok" && (
          <>
            <OkIcon />쓸 수 있는 닉네임이에요
          </>
        )}
        {check.kind === "bad" && (
          <>
            <BadIcon />
            {check.message}
          </>
        )}
      </span>
    </div>
  );
}

/** "2027년 1월 11일" */
function longDate(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일`;
}

/** 6f 닉네임 바꾸기. 6e 맨 위나 MY의 커뮤니티 칸에서 연다. 아직 닉네임이 없으면 여기서 처음 정한다. */
export function NicknameSheet({ me, onClose }: { me: CommunityMe; onClose: () => void }) {
  const [value, setValue] = useState("");
  // 서버가 거절한 까닭이나 아직 바꿀 수 없다는 안내. 입력을 고치면 사라진다
  const [refused, setRefused] = useState<string | null>(null);
  const checked = useNicknameCheck(value, me.nickname);
  const check: NicknameCheck = refused ? { kind: "bad", message: refused } : checked;
  const first = me.nickname === null;
  const save = useSaveNickname(() => {
    toast(first ? "닉네임을 정했어요" : "닉네임을 바꿨어요");
    onClose();
  });

  const submit = () => {
    if (me.changeable_at && Date.now() < new Date(me.changeable_at).getTime()) {
      setRefused(
        `닉네임은 30일에 한 번 바꿀 수 있어요. ${longDate(me.changeable_at)}부터 바꿀 수 있어요.`,
      );
      return;
    }
    save.mutate(value.trim(), {
      onError: (e) => setRefused(errorMessage(e)),
    });
  };

  return (
    <BottomSheet
      label={first ? "닉네임 정하기" : "닉네임 바꾸기"}
      onClose={onClose}
      className="flex flex-col gap-[18px] px-6 pt-1 pb-[34px]"
    >
      <SheetTitle>{first ? "닉네임 정하기" : "닉네임 바꾸기"}</SheetTitle>
      {me.nickname && (
        <div className="flex items-center justify-between text-sm">
          <span className="text-muted">지금 닉네임</span>
          <span className="font-bold">{me.nickname}</span>
        </div>
      )}
      <NicknameField
        large
        label="닉네임"
        value={value}
        onChange={(next) => {
          setValue(next);
          setRefused(null);
        }}
        check={check}
      />
      {!first && (
        <p className="text-muted text-[13px] leading-normal">
          이미 쓴 글과 댓글에도 새 닉네임이 보여요.
        </p>
      )}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={onClose}
          className="bg-surface h-14 flex-1 rounded-2xl text-base font-bold"
        >
          취소
        </button>
        <button
          type="button"
          disabled={check.kind !== "ok" || save.isPending}
          onClick={submit}
          className="bg-primary disabled:bg-line-strong h-14 flex-1 rounded-2xl text-base font-bold text-white transition-colors duration-200"
        >
          {first ? "정하기" : "바꾸기"}
        </button>
      </div>
    </BottomSheet>
  );
}
