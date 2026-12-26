"use client";

import { useMutation } from "@tanstack/react-query";
import { motion } from "motion/react";
import { useId, useState } from "react";
import { useSheet } from "@/hooks/useSheet";
import { useSignOut } from "@/hooks/useSignOut";
import { errorMessage } from "@/lib/api";
import { toast } from "@/stores/toastStore";
import { cn } from "@/utils/cn";
import { myApi } from "../api";

/** 탈퇴 전에 확인할 것. 서버의 app/withdraw.py가 지우는 것과 맞춘다. */
const NOTES = [
  "이수내역, 성적, 로드맵, 저장한 선배 로드맵이 모두 삭제되고 되돌릴 수 없어요.",
  "커뮤니티 글과 댓글, 채팅도 삭제돼요. 답글이 달린 댓글은 '삭제된 댓글이에요'로 보여요.",
];

/**
 * 탈퇴 확인 창. MY의 "탈퇴하기"를 누르면 화면 가운데에 뜬다 (따로 된 화면이었다가 2026-12-19에 창으로 바꿨다).
 * 탈퇴 전에 확인할 것을 보여주고, 확인 칸을 눌러야 탈퇴할 수 있다.
 */
export function LeaveDialog({ onClose }: { onClose: () => void }) {
  const dialog = useSheet(onClose);
  const titleId = useId();
  const signOut = useSignOut();
  const [checked, setChecked] = useState(false);
  const withdraw = useMutation({
    mutationFn: myApi.withdraw,
    onSuccess: () => {
      signOut();
      toast("탈퇴했어요");
    },
    onError: (e) => toast(errorMessage(e)),
  });
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center px-5 pl-[calc(var(--side,0px)+20px)]">
      <motion.button
        type="button"
        aria-label="닫기"
        onClick={onClose}
        className="bg-ink/45 absolute inset-0"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0, transition: { duration: 0.15, ease: "easeOut" } }}
        transition={{ duration: 0.2 }}
      />
      <motion.div
        ref={dialog}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="relative flex max-h-[calc(100dvh-40px)] w-full max-w-[420px] flex-col overflow-y-auto overscroll-contain rounded-[20px] bg-white px-5 pt-6 pb-4 outline-none"
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.15, ease: "easeOut" } }}
        transition={{ duration: 0.2, ease: "easeOut" }}
      >
        <h2 id={titleId} className="text-[21px] leading-[1.4] font-extrabold tracking-[-0.03em]">
          정말 탈퇴할까요?
        </h2>
        <section className="bg-danger-soft mt-3.5 flex flex-col gap-2.5 rounded-2xl px-4 py-4">
          <h3 className="text-danger text-[13.5px] font-bold">탈퇴 전 확인해 주세요</h3>
          <ul className="flex flex-col gap-2.5">
            {NOTES.map((line) => (
              <li
                key={line}
                className="flex items-start gap-2.5 text-[14.5px] leading-normal break-keep"
              >
                <span
                  aria-hidden="true"
                  className="bg-danger mt-2 size-1.5 flex-none rounded-full"
                />
                {line}
              </li>
            ))}
          </ul>
        </section>
        <button
          type="button"
          role="checkbox"
          aria-checked={checked}
          onClick={() => setChecked((c) => !c)}
          className={cn(
            "mt-3 flex min-h-[56px] flex-none items-center gap-3 rounded-2xl border-[1.5px] px-4 text-left transition-colors duration-200",
            checked ? "border-danger" : "border-line",
          )}
        >
          <span
            aria-hidden="true"
            className={cn(
              "flex size-6 flex-none items-center justify-center rounded-full border-[1.5px] text-[13px] font-extrabold text-white transition-colors duration-200",
              checked ? "border-danger bg-danger" : "border-line-strong bg-white",
            )}
          >
            {checked && "✓"}
          </span>
          <span className="flex-1 text-[15px] font-bold">위 내용을 확인했어요</span>
        </button>
        <div className="mt-4 flex flex-none gap-2">
          <button
            type="button"
            onClick={onClose}
            className="bg-surface press flex h-14 flex-1 items-center justify-center rounded-2xl text-[15.5px] font-bold"
          >
            계속 쓸게요
          </button>
          <button
            type="button"
            disabled={!checked || withdraw.isPending}
            onClick={() => withdraw.mutate()}
            className="bg-danger disabled:bg-line-strong press flex h-14 flex-1 items-center justify-center rounded-2xl text-[15.5px] font-bold text-white"
          >
            탈퇴하기
          </button>
        </div>
      </motion.div>
    </div>
  );
}
