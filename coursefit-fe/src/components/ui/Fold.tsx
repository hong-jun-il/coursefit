import { useId, type ReactNode } from "react";
import { cn } from "@/utils/cn";

/**
 * 접고 펴는 상자. 제목 줄을 누르면 몸통이 열리고 닫힌다. 내 로드맵과 선배 로드맵의 학기 한 줄에 쓴다.
 * 접혀 있으면 회색 바탕, 펼치면 흰 바탕에 테두리다.
 */
export function Fold({
  label,
  open,
  onToggle,
  title,
  actions,
  closedClassName,
  openClassName,
  children,
}: {
  /** 화면 낭독기가 읽을 이름 (예: 3학년 2학기) */
  label: string;
  open: boolean;
  onToggle: () => void;
  /** 제목 줄 가운데. 눌러서 접고 편다 */
  title: ReactNode;
  /** 제목 줄 오른쪽, 화살표 앞에 두는 버튼 (예: + 담기) */
  actions?: ReactNode;
  /** 접혀 있을 때의 바탕을 바꾼다 (예: 지금 학기를 푸르게) */
  closedClassName?: string;
  /** 펼쳤을 때의 테두리와 바탕을 바꾼다. 테두리 굵기까지 적는다 (예: 방금 추가한 학기를 파란 테두리로) */
  openClassName?: string;
  children: ReactNode;
}) {
  const bodyId = useId();
  return (
    <section
      aria-label={label}
      className={cn(
        "rounded-[14px] transition-colors duration-200",
        open
          ? (openClassName ?? "border-line border bg-white")
          : cn("border", closedClassName ?? "border-surface bg-surface"),
      )}
    >
      <div className="flex min-h-[54px] items-center gap-2 px-[15px]">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-controls={bodyId}
          className="flex min-h-[54px] min-w-0 flex-1 items-center gap-2 text-left"
        >
          {title}
        </button>
        {actions}
        {/* 화살표도 눌러서 접고 펼 수 있다. 같은 동작의 버튼이 앞에 있어 낭독기에는 숨긴다 */}
        <button
          type="button"
          onClick={onToggle}
          tabIndex={-1}
          aria-hidden="true"
          className="flex h-[54px] flex-none items-center"
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={cn(
              "text-muted transition-transform duration-200 motion-reduce:transition-none",
              open && "rotate-180",
            )}
          >
            <path d="M5 7.5l5 5 5-5" />
          </svg>
        </button>
      </div>
      <div
        id={bodyId}
        className={cn(
          "grid transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none",
          open ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
        )}
      >
        <div inert={!open} className="overflow-hidden">
          <div className="flex flex-col gap-2 px-[9px] pt-0.5 pb-[9px]">{children}</div>
        </div>
      </div>
    </section>
  );
}

export type Lane = "학점인정" | "교과" | "비교과" | "자격증" | "교외";

/** 종류마다의 이름과 색. 학점 인정은 갈색, 교과는 파랑, 비교과는 하늘, 자격증은 초록, 교외 활동은 회색이다. */
export const LANES: Record<Lane, { label: string; dot: string; text: string }> = {
  학점인정: {
    label: "학점 인정",
    dot: "bg-warn",
    text: "text-warn",
  },
  교과: {
    label: "교과",
    dot: "bg-primary-strong",
    text: "text-primary-strong",
  },
  비교과: {
    label: "비교과",
    dot: "bg-lane-program",
    text: "text-lane-program",
  },
  자격증: {
    label: "자격증",
    dot: "bg-success-deep",
    text: "text-success-deep",
  },
  교외: {
    label: "교외 활동",
    dot: "bg-lane-outside",
    text: "text-lane-outside",
  },
};

/** 펼친 학기 안의 종류 상자: 제목(점, 이름, 개수)과 그 아래 흰 줄들. */
export function LaneBox({
  lane,
  count,
  aside,
  children,
}: {
  lane: Lane;
  /** 이름 옆의 개수 (예: 4과목 · 12학점) */
  count: string;
  /** 제목 줄 오른쪽 끝에 둘 것 (예: 종정시 기록) */
  aside?: ReactNode;
  children: ReactNode;
}) {
  const style = LANES[lane];
  return (
    <div className="bg-surface flex flex-col gap-1.5 rounded-xl px-2 pt-1 pb-2">
      <h3 className="flex min-h-[34px] items-center gap-2 px-1.5">
        <span aria-hidden="true" className={cn("size-2 flex-none rounded-full", style.dot)} />
        <span className={cn("text-[13.5px] font-bold", style.text)}>{style.label}</span>
        <span className="text-muted text-[12.5px] font-normal">{count}</span>
        {aside && <span className="ml-auto flex-none">{aside}</span>}
      </h3>
      <ul className="flex flex-col gap-1.5">{children}</ul>
    </div>
  );
}

/** 종류 상자 안의 흰 줄 하나의 모양. */
export const laneRow =
  "flex min-h-11 w-full items-center gap-2 rounded-[10px] bg-white px-3 py-2 text-left";
