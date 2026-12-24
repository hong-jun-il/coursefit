import { cn } from "@/utils/cn";

/** 안 읽은 메시지 수 (시안 4c-4). 0이면 그리지 않는다. */
export function CountBadge({ count, className }: { count: number; className?: string }) {
  if (count === 0) return null;
  return (
    <span
      className={cn(
        "bg-danger flex h-5 min-w-5 flex-none items-center justify-center rounded-full px-1.5 text-[11.5px] leading-none font-extrabold text-white tabular-nums",
        className,
      )}
    >
      <span className="sr-only">안 읽은 메시지 </span>
      {count > 99 ? "99+" : count}
    </span>
  );
}
