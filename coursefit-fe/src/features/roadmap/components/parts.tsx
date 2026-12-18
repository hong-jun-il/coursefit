import type { RoadmapBrief, TermAt } from "@/types/roadmap";
import { shortUnitName } from "@/utils/korean";

/** "4학년 2학기" */
export const termName = (at: TermAt) => `${at.year}학년 ${at.term}학기`;

/** 대표 로드맵 표시. */
export function MainTag() {
  return (
    <span className="bg-primary flex-none rounded-md px-1.5 py-0.5 text-[11.5px] font-bold text-white">
      대표
    </span>
  );
}

/** 고른 MD 과정의 과목이라는 표시 (시안 3g-1). 전공 구분 태그 옆에 붙는다. */
export function MdBadge() {
  return (
    <span className="bg-success-soft text-success-deep flex-none rounded-full px-2 py-[3px] text-[11.5px] leading-none font-extrabold">
      MD
    </span>
  );
}

/** 들은 과목은 종정시에서 온 기록이라 고칠 수 없다는 표시. */
export function RecordTag() {
  return (
    <span className="text-muted flex items-center gap-[3px] text-xs font-semibold">
      <svg
        width="12"
        height="12"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
        aria-hidden="true"
      >
        <rect x="5" y="10.5" width="14" height="10" rx="2" />
        <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
      </svg>
      종정시 기록
    </span>
  );
}

/** 로드맵 이름 아래의 한 줄: "모바일소프트웨어 × 빅데이터 · 4학년 2학기 졸업" */
export function roadmapSub({ tracks, graduates }: RoadmapBrief): string {
  return `${tracks.map(shortUnitName).join(" × ")} · ${graduates.year}학년 ${graduates.term}학기 졸업`;
}
