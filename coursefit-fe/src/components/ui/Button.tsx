import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/utils/cn";

type Variant = "primary" | "secondary" | "text" | "link";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  /** 부모 너비를 다 채울지. 하단 주 버튼은 기본으로 채운다. */
  block?: boolean;
};

const styles: Record<Variant, string> = {
  primary:
    "min-h-14 rounded-2xl bg-primary px-5 py-2 text-[17px] leading-snug font-bold text-white disabled:bg-line-strong",
  secondary: "h-14 rounded-2xl bg-surface px-5 text-base font-bold text-ink disabled:text-hint",
  text: "min-h-11 px-2 text-sm text-hint underline underline-offset-2",
  // 목록 아래에서 더 보여 주는 줄 (시안 1b-4 "나머지 8개 트랙 보기 ›")
  link: "min-h-11 px-2 text-sm font-bold text-primary",
};

export function Button({ variant = "primary", block = true, className, type, ...rest }: Props) {
  return (
    <button
      type={type ?? "button"}
      className={cn(
        "inline-flex items-center justify-center",
        variant === "text" ? "transition-opacity duration-150 active:opacity-60" : "press",
        styles[variant],
        block && variant !== "text" && "w-full",
        className,
      )}
      {...rest}
    />
  );
}
