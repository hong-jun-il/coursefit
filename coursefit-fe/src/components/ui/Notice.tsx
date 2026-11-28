import type { ReactNode } from "react";
import { cn } from "@/utils/cn";

type Tone = "info" | "success" | "warn" | "danger";

const tones: Record<Tone, { box: string; dot: string; mark: string }> = {
  info: { box: "bg-primary-soft text-primary-deep", dot: "bg-primary", mark: "i" },
  success: { box: "bg-success-soft text-success-deep", dot: "bg-success", mark: "✓" },
  warn: { box: "bg-warn-soft text-warn", dot: "bg-warn", mark: "!" },
  danger: { box: "bg-danger-soft text-danger", dot: "bg-danger", mark: "!" },
};

/** 안내·성공·주의 문구 상자. */
export function Notice({
  tone = "info",
  children,
  className,
}: {
  tone?: Tone;
  children: ReactNode;
  className?: string;
}) {
  const t = tones[tone];
  return (
    <div
      role={tone === "danger" ? "alert" : undefined}
      className={cn("flex items-start gap-2.5 rounded-2xl px-4 py-3.5", t.box, className)}
    >
      <span
        aria-hidden
        className={cn(
          "mt-px flex size-5 flex-none items-center justify-center rounded-full text-xs font-extrabold text-white",
          t.dot,
        )}
      >
        {t.mark}
      </span>
      <span className="text-sm leading-normal">{children}</span>
    </div>
  );
}
