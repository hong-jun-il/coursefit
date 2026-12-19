import { CloseIcon } from "@/components/ui/icons";
import { cn } from "@/utils/cn";
import { noTimeLabel } from "./SectionRows";
import { toneClass } from "./WeekGrid";

/**
 * 시간이 없는 강의(온라인 등) 한 줄. 주간표 아래에 둔다.
 * onClick을 주면 누를 수 있고, onRemove를 주면 데스크톱에서 마우스를 올렸을 때 빼는 단추가 나온다.
 */
export function UntimedRow({
  section,
  tone,
  onClick,
  onRemove,
}: {
  section: { name: string; section: string; method: string };
  /** 색 번호 (toneClass) */
  tone: number;
  onClick?: () => void;
  onRemove?: () => void;
}) {
  const inner = "flex min-h-11 min-w-0 flex-1 items-center gap-2 px-3 text-left lg:gap-2.5 lg:px-4";
  const text = (
    <>
      <span className="flex-none rounded-md bg-white/70 px-[7px] py-[3px] text-[11.5px] font-bold">
        {noTimeLabel(section.method)}
      </span>
      <span className="min-w-0 flex-1 text-[13.5px] font-bold break-keep lg:text-sm">
        {section.name} {section.section}
      </span>
    </>
  );
  return (
    <div
      className={cn(
        "group/row mt-2.5 flex min-h-11 w-full items-center rounded-xl lg:ml-2 lg:w-[calc(100%-8px)]",
        toneClass(tone),
      )}
    >
      {onClick ? (
        <button
          type="button"
          onClick={onClick}
          className={cn(inner, "transition-opacity duration-150 active:opacity-60")}
        >
          {text}
        </button>
      ) : (
        <div className={inner}>{text}</div>
      )}
      {onRemove && (
        <button
          type="button"
          aria-label={`${section.name} ${section.section} 빼기`}
          onClick={onRemove}
          className="mr-2.5 hidden size-[22px] flex-none items-center justify-center opacity-0 transition-opacity duration-150 group-hover/row:opacity-60 hover:opacity-100! focus-visible:opacity-100 lg:[@media(hover:hover)]:flex"
        >
          <CloseIcon size={13} />
        </button>
      )}
    </div>
  );
}
