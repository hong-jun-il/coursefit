import Link from "next/link";
import type { HomeRoadmap } from "@/types/home";
import { shortUnitName } from "@/utils/korean";
import { HomeCard } from "./HomeCard";

/** 탐색 로드맵(시안 2b): 트랙을 정하기 전에 만들어 둔 조합. */
export function ExploreCard({ roadmap }: { roadmap: Extract<HomeRoadmap, { kind: "explore" }> }) {
  return (
    <HomeCard
      title="탐색 로드맵"
      aside={
        <Link
          href="/roadmap"
          className="text-primary relative text-[13px] font-semibold transition-opacity duration-150 after:absolute after:-inset-x-3 after:-inset-y-3.5 active:opacity-60"
        >
          내 로드맵 ›
        </Link>
      }
    >
      <p className="text-muted text-[13.5px] leading-[1.4]">
        <b className="text-ink">{roadmap.combos.length}개</b> 조합을 만들어 두었어요.
      </p>
      <ul className="flex flex-col gap-2">
        {roadmap.combos.map((combo) => (
          <li
            key={`${combo.track1}-${combo.track2}`}
            className="bg-surface rounded-[14px] px-3.5 py-3 text-sm font-semibold"
          >
            {shortUnitName(combo.track1)} × {shortUnitName(combo.track2)}
          </li>
        ))}
      </ul>
    </HomeCard>
  );
}
