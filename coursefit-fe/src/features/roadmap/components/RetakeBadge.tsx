import { cn } from "@/utils/cn";

/** 이미 학점을 받은 과목을 다시 듣는 중이라는 표시. 주의 색으로 눈에 띄게 한다. */
export function RetakeBadge({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "bg-warn-soft text-warn flex-none rounded-full px-2 py-[3px] text-[11.5px] leading-none font-extrabold",
        className,
      )}
    >
      재수강
    </span>
  );
}
