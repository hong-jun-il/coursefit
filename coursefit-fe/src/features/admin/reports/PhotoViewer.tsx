"use client";

import { motion } from "motion/react";
import Image from "next/image";
import { useState, type KeyboardEvent } from "react";
import { BackIcon, CloseIcon } from "@/components/ui/icons";
import { useSheet } from "@/hooks/useSheet";
import type { ReportPhoto } from "@/types/admin";
import { cn } from "@/utils/cn";

/** 신고된 글의 사진을 크게 본다 (시안 A4-2-1). 양옆 단추나 화살표 키로 넘긴다. */
export function PhotoViewer({
  photos,
  start,
  onClose,
}: {
  photos: ReportPhoto[];
  start: number;
  onClose: () => void;
}) {
  const dialog = useSheet(onClose);
  const [at, setAt] = useState(start);
  const photo = photos[at];
  const go = (step: number) => {
    const next = Math.min(photos.length - 1, Math.max(0, at + step));
    setAt(next);
    // 끝까지 넘기면 누른 단추가 사라진다. 초점을 창으로 옮겨 화살표 키가 계속 듣게 한다
    if (next === 0 || next === photos.length - 1) dialog.current?.focus();
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "ArrowLeft") go(-1);
    if (event.key === "ArrowRight") go(1);
  };
  return (
    <motion.div
      ref={dialog}
      role="dialog"
      aria-modal="true"
      aria-label="사진 크게 보기"
      tabIndex={-1}
      onKeyDown={onKeyDown}
      className="bg-ink/85 fixed inset-0 z-40 flex flex-col items-center justify-center gap-5 p-6 outline-none"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.15, ease: "easeOut" } }}
      transition={{ duration: 0.2 }}
    >
      {/* 사진 바깥을 누르면 닫힌다 */}
      <button
        type="button"
        tabIndex={-1}
        aria-hidden="true"
        onClick={onClose}
        className="absolute inset-0 cursor-default"
      />
      <Image
        key={photo.url}
        src={photo.url}
        alt={`사진 ${at + 1}`}
        width={photo.width}
        height={photo.height}
        unoptimized
        className="relative max-h-[78dvh] w-auto max-w-[min(960px,80vw)] rounded-xl object-contain"
      />
      <span className="relative text-[15px] font-bold text-white tabular-nums">
        {at + 1} / {photos.length}
      </span>
      <button
        type="button"
        onClick={onClose}
        aria-label="닫기"
        className="press absolute top-6 right-6 flex size-11 items-center justify-center rounded-xl bg-white/20 text-white"
      >
        <CloseIcon />
      </button>
      {at > 0 && <Turn side="left" onClick={() => go(-1)} />}
      {at < photos.length - 1 && <Turn side="right" onClick={() => go(1)} />}
    </motion.div>
  );
}

function Turn({ side, onClick }: { side: "left" | "right"; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={side === "left" ? "이전 사진" : "다음 사진"}
      className={cn(
        "press absolute top-1/2 flex size-12 -translate-y-1/2 items-center justify-center rounded-full bg-white/20 text-white",
        side === "left" ? "left-6" : "right-6",
      )}
    >
      <BackIcon className={side === "right" ? "rotate-180" : undefined} />
    </button>
  );
}
