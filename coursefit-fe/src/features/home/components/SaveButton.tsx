"use client";

import { AnimatePresence, motion } from "motion/react";
import { useSaveProgram } from "@/hooks/usePrograms";
import type { Program } from "@/types/home";
import { cn } from "@/utils/cn";

/** 프로그램을 담거나 빼는 버튼. 담은 뒤에는 "담음 ✓"으로 바뀐다. */
export function SaveButton({
  program,
  label,
  className,
}: {
  program: Program;
  /** 아직 담지 않았을 때의 글자 */
  label: string;
  className?: string;
}) {
  const save = useSaveProgram();
  return (
    <button
      type="button"
      aria-pressed={program.saved}
      aria-label={`${program.title} ${program.saved ? "빼기" : "담기"}`}
      onClick={() => save.mutate({ id: program.id, saved: !program.saved })}
      className={cn(
        "flex h-11 flex-none items-center justify-center overflow-hidden rounded-xl text-sm font-bold transition-[color,background-color,scale] duration-200 active:scale-[0.96]",
        program.saved ? "bg-surface text-muted" : "bg-primary-soft text-primary-strong",
        className,
      )}
    >
      {/* 글자가 아래에서 올라오며 바뀐다. 처음 그릴 때는 움직이지 않는다. */}
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={program.saved ? "saved" : "idle"}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.12, ease: "easeOut" }}
        >
          {program.saved ? "담음 ✓" : label}
        </motion.span>
      </AnimatePresence>
    </button>
  );
}
