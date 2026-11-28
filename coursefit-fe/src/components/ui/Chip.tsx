import type { ReactNode } from "react";
import { cn } from "@/utils/cn";

type Tone = "primary" | "neutral" | "warn" | "success";

const tones: Record<Tone, string> = {
  primary: "bg-primary-soft text-primary-strong",
  neutral: "bg-surface text-muted",
  warn: "bg-warn-soft text-warn",
  success: "bg-success-soft text-success-deep",
};

/** 둥근 알약 모양 표시 (유형, 조건 배지 등). size="sm"은 목록 안의 작은 태그. */
export function Chip({
  tone = "primary",
  size = "md",
  children,
}: {
  tone?: Tone;
  size?: "sm" | "md";
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex flex-none items-center font-bold",
        size === "md"
          ? "rounded-full px-3 py-1.5 text-[13.5px]"
          : "rounded-[5px] px-1.5 py-0.5 text-[11px]",
        tones[tone],
      )}
    >
      {children}
    </span>
  );
}
