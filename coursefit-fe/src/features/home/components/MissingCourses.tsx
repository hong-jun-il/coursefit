import type { BreakdownPart } from "@/types/home";
import { cn } from "@/utils/cn";

/** 꼭 들어야 하는데 아직 안 들은 과목의 이름. 좁으면 과목 단위로 줄을 바꾼다. */
export function MissingCourses({
  parts,
  className,
}: {
  parts: BreakdownPart[];
  className?: string;
}) {
  return parts.map(
    (part) =>
      part.missing &&
      part.missing.length > 0 && (
        <span key={part.label} className={cn("text-hint leading-[1.45] font-medium", className)}>
          남은 {part.label}{" "}
          {part.missing.map((name, i) => (
            <span key={name} className="text-danger inline-block font-bold">
              {name}
              {i < part.missing!.length - 1 && <>,&nbsp;</>}
            </span>
          ))}
        </span>
      ),
  );
}
