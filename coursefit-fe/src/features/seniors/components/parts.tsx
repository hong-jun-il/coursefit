import type { ReactNode } from "react";
import type { SeniorCard, SeniorResult } from "@/types/seniors";
import { cn } from "@/utils/cn";
import { shortUnitName } from "@/utils/korean";

/** "모바일소프트웨어 × 빅데이터" */
export function comboOf(tracks: string[]): string {
  return tracks.map(shortUnitName).join(" × ");
}

/** 학기 이름 옆의 작은 파란 표시 (예: 담을 거리 3). */
export function Badge({ children }: { children: ReactNode }) {
  return (
    <span className="bg-primary-soft text-primary-strong flex-none rounded-md px-1.5 py-0.5 text-[11.5px] font-bold">
      {children}
    </span>
  );
}

const RESULT_TONE: Record<SeniorResult, string> = {
  취업: "bg-success-soft text-success-deep",
  대학원: "bg-grad-soft text-grad",
  "재학 중": "bg-surface-2 text-muted",
  기타: "bg-warn-soft text-warn",
};

/** 선배가 누구인지 보여주는 칩: 학번, 결과, 하는 일, 있는 곳. */
export function CareerChips({
  card,
  large = false,
}: {
  card: Pick<SeniorCard, "cohort" | "result" | "job" | "place">;
  /** 상세 화면의 조금 큰 모양 */
  large?: boolean;
}) {
  const size = large
    ? "rounded-lg px-[9px] py-[5px] text-[13px]"
    : "rounded-[7px] px-2 py-1 text-[12.5px]";
  return (
    <span className={cn("flex min-w-0 flex-wrap font-bold", large ? "gap-1.5" : "gap-[5px]")}>
      <span
        className={cn(
          "border-line-chip flex-none border bg-white",
          large
            ? "rounded-lg px-2 py-1 text-[13px]"
            : "rounded-[7px] px-[7px] py-[3px] text-[12.5px]",
        )}
      >
        {card.cohort}
      </span>
      {card.result && (
        <span className={cn("flex-none", size, RESULT_TONE[card.result])}>{card.result}</span>
      )}
      {card.job && (
        <span className={cn("bg-primary-soft text-primary-strong min-w-0 truncate", size)}>
          {card.job}
        </span>
      )}
      {card.place && (
        <span className={cn("bg-surface text-body min-w-0 truncate", size)}>{card.place}</span>
      )}
    </span>
  );
}

export function BookmarkIcon({ filled, className }: { filled: boolean; className?: string }) {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M7 4h10a1 1 0 0 1 1 1v15l-6-4-6 4V5a1 1 0 0 1 1-1z" />
    </svg>
  );
}
