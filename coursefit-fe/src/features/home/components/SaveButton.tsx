"use client";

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
        "flex h-11 flex-none items-center justify-center rounded-xl text-sm font-bold transition-colors duration-200",
        program.saved ? "bg-surface text-muted" : "bg-primary-soft text-primary-strong",
        className,
      )}
    >
      {program.saved ? "담음 ✓" : label}
    </button>
  );
}
