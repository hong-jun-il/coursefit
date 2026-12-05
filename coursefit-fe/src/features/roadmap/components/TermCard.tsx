import { lift } from "@/components/ui";
import type { RoadmapTerm } from "@/types/roadmap";
import { cn } from "@/utils/cn";
import { credits } from "@/utils/format";
import { RetakeBadge } from "./RetakeBadge";

const SHOWN = 3;

/** 학점 옆에 굵게 보여줄 값: 지난 학기는 학기 평점, 지금 학기는 "수강 중", 앞으로는 "계획". */
function status(term: RoadmapTerm): { text: string; className: string } | null {
  if (term.state === "current") return { text: "수강 중", className: "text-progress-deep" };
  if (term.state === "planned") return { text: "계획", className: "text-primary-strong" };
  return term.gpa !== null ? { text: term.gpa.toFixed(2), className: "text-ink" } : null;
}

/** 로드맵의 학기 한 칸: 과목 몇 개와 학점. 누르면 그 학기의 상세가 열린다. */
export function TermCard({ term, onOpen }: { term: RoadmapTerm; onOpen: () => void }) {
  const past = term.state === "done";
  const mark = status(term);
  const more = term.items.length - SHOWN;
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`${term.year}학년 ${term.term}학기 상세 보기`}
      className={cn(
        "flex min-h-[150px] min-w-0 flex-col gap-1.5 rounded-[14px] border-[1.5px] px-3 pt-2.5 pb-3 text-left active:scale-[0.98]",
        lift,
        past && "border-surface bg-surface",
        term.state === "current" && "border-progress bg-white",
        term.state === "planned" && "border-plan border-dashed bg-white",
      )}
    >
      <span className="flex items-baseline justify-between">
        <span className="text-[13.5px] font-bold">{term.term}학기</span>
        <span className="flex items-baseline gap-[5px] tabular-nums">
          <span className="text-muted text-xs font-semibold">{credits(term.credits)}학점</span>
          {mark && (
            <span className={cn("text-sm font-extrabold", mark.className)}>{mark.text}</span>
          )}
        </span>
      </span>
      {term.items.slice(0, SHOWN).map((item, i) => (
        <span key={`${item.name}-${i}`} className="flex min-w-0 items-center gap-1.5">
          <span className="min-w-0 flex-1 truncate text-[13px] leading-[1.4] font-semibold">
            {item.name}
          </span>
          {item.retake ? (
            <RetakeBadge />
          ) : (
            // A 학점은 눈에 띄게 한다
            <span
              className={cn(
                "min-w-[22px] flex-none text-right text-[13px] font-extrabold",
                item.grade?.startsWith("A") && "text-primary-strong",
              )}
            >
              {item.grade}
            </span>
          )}
        </span>
      ))}
      <span className="mt-auto flex min-h-8 items-center justify-between gap-1.5">
        <span className="text-muted text-xs font-semibold">{more > 0 && `+${more}개 더`}</span>
        {!past && (
          <span className="bg-primary-soft text-primary-strong flex h-8 items-center gap-[3px] rounded-full px-3 text-[13px] font-bold">
            <span className="text-[15px] leading-none">+</span>담기
          </span>
        )}
      </span>
    </button>
  );
}
