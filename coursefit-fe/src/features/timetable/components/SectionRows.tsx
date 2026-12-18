import type { FoundSection, LectureTime } from "@/types/timetable";
import { cn } from "@/utils/cn";
import { withGwa } from "@/utils/korean";

const DAYS = ["월", "화", "수", "목", "금", "토", "일"];

function clock(minutes: number): string {
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;
}

/** "금 10:00~13:00". 요일이 여럿이어도 묶지 않고 한 줄씩 쓴다. */
export function timeLine(time: LectureTime): string {
  return `${DAYS[time.day]} ${clock(time.start)}~${clock(time.end)}`;
}

/** 시간이 없는 분반을 부르는 말 */
export function noTimeLabel(method: string): string {
  return method === "온라인100%" ? "온라인" : "시간 없음";
}

function LockIcon() {
  return (
    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="5" y="11" width="14" height="9" rx="2" fill="currentColor" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" stroke="currentColor" strokeWidth="2.4" />
    </svg>
  );
}

/**
 * 한 과목의 분반을 고르는 줄들 (시안 5e, 5f). 시간, 분반·교수·강의실을 보여준다.
 * 야간 분반(주간 학생)과 내 강의와 겹치는 분반은 보이되 고를 수 없다.
 */
export function SectionRows({
  name,
  sections,
  selected,
  onSelect,
}: {
  /** 과목 이름 (화면 낭독기용) */
  name: string;
  sections: FoundSection[];
  selected: number | null;
  onSelect: (section: FoundSection) => void;
}) {
  return (
    <div role="radiogroup" aria-label={`${name} 분반`} className="flex flex-col gap-0.5">
      {sections.map((section) => {
        const on = section.id === selected;
        const off = section.locked || Boolean(section.clash);
        const places = [...new Set(section.times.map((time) => time.place).filter(Boolean))];
        const sub = [section.section, section.professor, places.join(", ")].filter(Boolean);
        return (
          <button
            key={section.id}
            type="button"
            role="radio"
            aria-checked={on}
            aria-disabled={off}
            onClick={() => !off && onSelect(section)}
            className={cn(
              "flex min-h-[52px] w-full items-center gap-3 rounded-xl px-3 py-[7px] text-left transition-colors duration-200",
              on ? "bg-primary-soft" : !off && "hover:bg-surface/70",
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                "size-5 flex-none rounded-full bg-white transition-[border-width,border-color] duration-200",
                on ? "border-primary border-[6px]" : "border-line-strong border-2",
              )}
            />
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span
                className={cn(
                  "flex items-center gap-1.5 text-[14.5px] font-bold tabular-nums",
                  on ? "text-primary-deep" : off && "text-muted",
                )}
              >
                <span className="flex flex-col gap-px">
                  {section.times.length > 0 ? (
                    section.times.map((time) => (
                      <span key={`${time.day}-${time.start}`} className="whitespace-nowrap">
                        {timeLine(time)}
                      </span>
                    ))
                  ) : (
                    <span>{noTimeLabel(section.method)}</span>
                  )}
                </span>
                {section.night && (
                  <span className="bg-surface-2 text-muted flex items-center gap-[3px] rounded-md py-0.5 pr-[7px] pl-[5px] text-xs font-bold">
                    {section.locked && <LockIcon />}
                    야간
                  </span>
                )}
              </span>
              <span
                className={cn(
                  "text-[12.5px]",
                  section.clash ? "text-danger" : on ? "text-primary-strong" : "text-muted",
                )}
              >
                {section.clash
                  ? `${section.section} · ${section.professor} · ${withGwa(section.clash.name)} 겹쳐요`
                  : sub.join(" · ")}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
