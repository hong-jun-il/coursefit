"use client";

import { motion } from "motion/react";
import { useSheet } from "@/hooks/useSheet";

/** 6c-1 트랙이 없는 1학년이 글을 쓰려고 할 때의 안내. */
export function NoTrackDialog({
  onClose,
  onBrowse,
}: {
  onClose: () => void;
  onBrowse: () => void;
}) {
  const dialog = useSheet(onClose);
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center px-6 pl-[calc(var(--side,0px)+24px)]">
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
        role="dialog"
        aria-modal="true"
        aria-labelledby="no-track-title"
        tabIndex={-1}
        className="relative flex w-full max-w-[382px] flex-col gap-2 rounded-[20px] bg-white px-5 pt-6 pb-[18px] outline-none"
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.15, ease: "easeOut" } }}
        transition={{ duration: 0.2, ease: "easeOut" }}
      >
        <h2 id="no-track-title" className="text-[19px] font-extrabold tracking-[-0.02em]">
          트랙을 정하면
          <br />
          글을 쓸 수 있어요
        </h2>
        <p className="text-muted text-[14.5px] leading-[1.5]">
          지금은 글을 읽고 댓글을 달 수 있어요.
        </p>
        <div className="mt-3 flex gap-2">
          <button
            type="button"
            onClick={onClose}
            className="bg-surface press h-14 flex-1 rounded-2xl text-[15px] font-bold"
          >
            확인
          </button>
          <button
            type="button"
            onClick={onBrowse}
            className="bg-primary press h-14 flex-1 rounded-2xl text-[15px] font-bold text-white"
          >
            트랙 둘러보기
          </button>
        </div>
      </motion.div>
    </div>
  );
}
