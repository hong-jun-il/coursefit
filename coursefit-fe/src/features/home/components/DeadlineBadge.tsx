import { cn } from "@/utils/cn";

/** 신청 마감까지 남은 날: "오늘 마감", "D-6". 신청할 수 없으면 "마감". */
export function DeadlineBadge({ dDay, open }: { dDay: number | null; open: boolean }) {
  const today = open && dDay === 0;
  const text = !open ? "마감" : dDay === null ? "신청 중" : today ? "오늘 마감" : `D-${dDay}`;
  return (
    <span
      className={cn(
        "rounded-md px-[7px] py-[3px] text-xs font-bold",
        today
          ? "bg-danger text-white"
          : open
            ? "bg-primary-soft text-primary-strong"
            : "bg-surface text-muted",
      )}
    >
      {text}
    </span>
  );
}
