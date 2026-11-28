import type { ReactNode } from "react";
import { cn } from "@/utils/cn";

/** 내용을 묶는 상자. tone="soft"는 회색 바탕, "outline"은 테두리만. */
export function Card({
  tone = "soft",
  title,
  aside,
  children,
  className,
}: {
  tone?: "soft" | "outline";
  title?: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        "flex flex-col gap-3 px-5 py-[18px]",
        tone === "soft" ? "bg-surface rounded-[18px]" : "border-line rounded-[20px] border",
        className,
      )}
    >
      {(title || aside) && (
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base font-bold">{title}</h2>
          {aside && <span className="text-muted text-[13px]">{aside}</span>}
        </div>
      )}
      {children}
    </section>
  );
}

/** 카드 안의 "이름 — 값" 한 줄. */
export function Row({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span className="text-muted flex-none text-[15px]">{label}</span>
      <span className="text-right text-[15.5px] font-bold">{value}</span>
    </div>
  );
}
