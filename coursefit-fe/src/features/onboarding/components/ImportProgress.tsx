import { cn } from "@/utils/cn";

const STAGES = ["로그인 확인", "수강·성적 기록 불러오는 중", "졸업요건 계산"];

/** 3a-1a 불러오는 중: 단계별 진행 표시. active보다 앞은 완료, 뒤는 대기. */
export function ImportProgress({ active }: { active: number }) {
  return (
    <ol className="bg-surface flex flex-col gap-4 rounded-[20px] px-[22px] py-5">
      {STAGES.map((label, i) => {
        const done = i < active;
        const running = i === active;
        return (
          <li key={label} className="flex items-center gap-3">
            <span
              aria-hidden
              className={cn(
                "flex size-[22px] flex-none items-center justify-center rounded-full text-xs font-extrabold text-white",
                done && "bg-success",
                running &&
                  "border-t-primary animate-spin border-[3px] border-[#cfe0f7] motion-reduce:animate-none",
                !done && !running && "border-line-strong border-2",
              )}
            >
              {done ? "✓" : ""}
            </span>
            <span
              className={cn(
                "text-[15.5px]",
                done || running ? "text-ink font-bold" : "text-muted font-medium",
              )}
            >
              {label}
              {done && <span className="sr-only"> 완료</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
