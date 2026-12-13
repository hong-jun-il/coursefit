import type { RoadmapItem } from "@/types/roadmap";
import { cn } from "@/utils/cn";

type Major = NonNullable<RoadmapItem["major"]>;

/**
 * 전공 구분마다 색을 달리한다. 전필은 빨강(danger), 전기는 초록, 전선은 보라.
 * 빨강은 원래 위험·경고에만 쓰지만, 꼭 들어야 하는 과목이 눈에 띄게 전필에도 쓴다 (2026-12-13).
 */
const BADGE: Record<Major, string> = {
  전필: "bg-danger-soft text-danger",
  전기: "bg-success-soft text-success-deep",
  전선: "bg-grad-soft text-grad",
};

/** 두 줄로 된 목록의 아랫줄에서 구분 글자에만 쓰는 색. 태그의 글자색과 같다. */
const TEXT: Record<Major, string> = {
  전필: "text-danger",
  전기: "text-success-deep",
  전선: "text-grad",
};

/** 과목 이름 옆의 전기·전필·전선 태그 (로드맵 메인). 전공 과목이 아니면 그리지 않는다. */
export function MajorBadge({ major }: { major: RoadmapItem["major"] }) {
  if (!major) return null;
  return (
    <span
      className={cn(
        "flex-none rounded-full px-2 py-[3px] text-[11.5px] leading-none font-extrabold",
        BADGE[major],
      )}
    >
      {major}
    </span>
  );
}

/** 아랫줄의 "2트랙 · 전기"에서 전기 글자. 나머지 글자는 그대로 두고 이 글자에만 색을 입힌다. */
export function MajorText({ major }: { major: RoadmapItem["major"] }) {
  if (!major) return null;
  return <span className={cn("font-semibold", TEXT[major])}>{major}</span>;
}
