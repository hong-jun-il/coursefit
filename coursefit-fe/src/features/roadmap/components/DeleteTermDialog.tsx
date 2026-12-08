"use client";

import { motion } from "motion/react";
import { useId } from "react";
import { useSheet } from "@/hooks/useSheet";

/** 3a 학기 삭제 확인: 추가한 학기를 담은 것과 함께 지울지 묻는다. */
export function DeleteTermDialog({
  year,
  term,
  pending,
  onConfirm,
  onClose,
}: {
  year: number;
  term: number;
  pending: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const dialog = useSheet(onClose);
  const titleId = useId();
  const bodyId = useId();
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center px-7">
      <motion.button
        type="button"
        aria-label="닫기"
        onClick={onClose}
        className="bg-ink/50 absolute inset-0"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
      />
      <motion.div
        ref={dialog}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={bodyId}
        tabIndex={-1}
        className="relative flex w-full max-w-[374px] flex-col gap-2.5 rounded-[20px] bg-white px-5 pt-6 pb-4 outline-none"
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.96 }}
        transition={{ duration: 0.2, ease: "easeOut" }}
      >
        <h2 id={titleId} className="text-[19px] leading-[1.4] font-extrabold tracking-[-0.02em]">
          {year}학년 {term}학기를 삭제할까요?
        </h2>
        <p id={bodyId} className="text-muted text-[14.5px] leading-[1.55]">
          담아 둔 과목과 활동도 모두 사라져요.
        </p>
        <div className="mt-2 flex gap-2">
          <button
            type="button"
            onClick={onClose}
            className="bg-surface flex h-[52px] flex-1 items-center justify-center rounded-[14px] text-[15.5px] font-bold transition-[scale] duration-200 active:scale-[0.98]"
          >
            취소
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={pending}
            className="bg-danger flex h-[52px] flex-1 items-center justify-center rounded-[14px] text-[15.5px] font-bold text-white transition-[scale,opacity] duration-200 active:scale-[0.98] disabled:opacity-60"
          >
            학기 삭제
          </button>
        </div>
      </motion.div>
    </div>
  );
}
