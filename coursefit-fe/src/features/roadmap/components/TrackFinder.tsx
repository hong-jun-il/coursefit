"use client";

import { useQuery } from "@tanstack/react-query";
import { AnimatePresence } from "motion/react";
import { useState } from "react";
import { BottomBar } from "@/components/layout/BottomBar";
import { SubHeader } from "@/components/layout/SubHeader";
import { WideHead } from "@/components/layout/WideHead";
import { Button, FilterChips, Spinner } from "@/components/ui";
import { LoadError } from "@/components/ui/LoadError";
import { DetailLink } from "@/features/tracks/DetailLink";
import { TrackDetailPanel } from "@/features/tracks/TrackDetailPanel";
import { TrackDetailView } from "@/features/tracks/TrackDetailView";
import { useIsDesktop } from "@/hooks/useIsDesktop";
import { queryKeys } from "@/lib/queryKeys";
import type { OtherTrack } from "@/types/roadmap";
import { cn } from "@/utils/cn";
import { withRo } from "@/utils/korean";
import { roadmapApi } from "../api";

const ALL = "전체";

/**
 * 3b-1b 다른 학부 트랙 찾기: 2트랙으로 바꿔 볼 트랙을 학교 전체에서 고른다.
 * 데스크톱에서는 왼쪽에 목록, 오른쪽에 누른 트랙의 상세를 두는 트랙 고르기 틀이다 (시안 8k).
 */
export function TrackFinder({
  current,
  onBack,
  onPick,
}: {
  /** 지금 2트랙 칸에 골라져 있는 트랙 */
  current: string | null;
  onBack: () => void;
  onPick: (track: { id: string; name: string; recognized: number }) => void;
}) {
  const { data, error } = useQuery({
    queryKey: queryKeys.otherTracks,
    queryFn: roadmapApi.otherTracks,
    retry: false,
  });
  const [query, setQuery] = useState("");
  const [division, setDivision] = useState(ALL);
  const [picked, setPicked] = useState<OtherTrack | null>(null);
  const [detail, setDetail] = useState<OtherTrack | null>(null);
  const desktop = useIsDesktop();

  if (error && !data) {
    return (
      <div data-wide className="flex flex-1 flex-col lg:gap-[18px] lg:px-7 lg:pt-6 lg:pb-7">
        <div className="contents lg:hidden">
          <SubHeader title="트랙 찾기" onBack={onBack} />
        </div>
        <WideHead onBack={onBack} backLabel="트랙 바꿔보기" />
        <div className="px-5 pt-6 lg:rounded-[20px] lg:bg-white lg:py-10">
          <LoadError error={error} />
        </div>
      </div>
    );
  }
  if (!data) return <Spinner />;

  const word = query.trim().replace(/\s/g, "");
  const groups = data.groups
    .filter((group) => division === ALL || group.division === division)
    .map((group) => ({
      ...group,
      units: group.units.filter((unit) => unit.name.replace(/\s/g, "").includes(word)),
    }))
    .filter((group) => group.units.length > 0);
  const chips = [ALL, ...data.groups.map((group) => group.division)].map((name) => ({
    id: name,
    label: name,
  }));
  const hasCrossOnly = groups.some((group) => group.units.some((unit) => unit.cross_only));
  // 주간 학생에게는 야간에만 열리는 트랙이, 야간 학생에게는 주간에만 열리는 트랙이 표시된다
  const other = data.day_night === "야간" ? "주간" : "야간";
  const chosenId = picked?.id ?? current;
  const units = data.groups.flatMap((group) => group.units);
  // 데스크톱의 오른쪽 판에 보이는 트랙: "자세히"를 누른 것, 없으면 고른 것, 그것도 없으면 보이는 목록의 첫 트랙
  const panel = detail ?? units.find((unit) => unit.id === chosenId) ?? groups[0]?.units[0] ?? null;
  const choose = (unit: OtherTrack) => {
    setPicked(unit);
    setDetail(null);
  };

  const search = (
    <input
      type="search"
      aria-label="트랙 이름 검색"
      placeholder="트랙 이름 검색"
      value={query}
      onChange={(event) => setQuery(event.target.value)}
      className="bg-surface placeholder:text-muted focus:border-primary mx-5 mt-3 h-12 flex-none rounded-xl border-2 border-transparent px-3.5 text-base transition-colors duration-200 outline-none focus:bg-white lg:mx-0 lg:mt-0"
    />
  );
  const filters = (
    <FilterChips
      label="학부"
      options={chips}
      value={division}
      onChange={setDivision}
      className="[scrollbar-width:none] px-5 pt-3 lg:flex-none lg:px-0 lg:pt-3 [&::-webkit-scrollbar]:hidden"
    />
  );
  const list = (
    <div className="flex flex-col px-6 pt-1 lg:-mx-2 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain lg:px-2">
      {groups.length === 0 && <p className="text-muted py-6 text-sm">찾은 트랙이 없어요.</p>}
      {groups.map((group) => (
        <section key={group.division} className="flex flex-col">
          <h3 className="text-muted pt-3.5 pb-1.5 text-[13px] font-bold">{group.division}</h3>
          <ul role="radiogroup" aria-label={group.division} className="flex flex-col">
            {group.units.map((unit) => {
              const selected = unit.id === chosenId;
              return (
                <li
                  key={unit.id}
                  className={cn(
                    "border-surface-2 lg:hover:bg-surface/70 flex items-center gap-3 border-t transition-colors duration-200 lg:-mx-2 lg:rounded-xl lg:px-2",
                    desktop && panel?.id === unit.id && "lg:bg-surface",
                  )}
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => choose(unit)}
                    className="flex min-h-[60px] min-w-0 flex-1 items-center gap-3 py-2 text-left transition-opacity duration-150 active:opacity-60"
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        "flex size-6 flex-none items-center justify-center rounded-full border-[1.5px] text-[13px] font-extrabold text-white",
                        selected ? "border-primary bg-primary" : "border-line-strong bg-white",
                      )}
                    >
                      {selected && "✓"}
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="flex items-center gap-1.5">
                        <span className="text-[15.5px] font-bold">{unit.name}</span>
                        {unit.cross_only && (
                          <span className="bg-warn-soft text-warn flex-none rounded-md px-1.5 py-0.5 text-[11.5px] font-bold">
                            {other}만 개설
                          </span>
                        )}
                      </span>
                      {unit.summary && (
                        <span className="text-muted truncate text-[12.5px]">{unit.summary}</span>
                      )}
                    </span>
                  </button>
                  <DetailLink name={unit.name} onClick={() => setDetail(unit)} />
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      {hasCrossOnly && (
        <p className="text-muted pt-3.5 text-[12.5px] leading-normal">
          내 과정({data.day_night})에 없는 트랙은 2트랙으로만 고를 수 있어요. 수업이{" "}
          {other === "야간" ? "저녁" : "낮"}에 열려요.
        </p>
      )}
    </div>
  );
  const button = (
    <Button disabled={!picked} onClick={() => picked && onPick(picked)}>
      {picked ? `${withRo(picked.name)} 바꿔보기` : "트랙을 골라 주세요"}
    </Button>
  );

  if (desktop) {
    return (
      <div data-wide className="flex flex-1 flex-col gap-[18px] px-7 pt-6 pb-7">
        <WideHead onBack={onBack} backLabel="트랙 바꿔보기" />
        <div className="flex flex-col gap-1">
          <h2 className="text-[26px] leading-[1.35] font-extrabold tracking-[-0.03em]">
            2트랙으로 바꿔볼 트랙을 골라 주세요
          </h2>
          <p className="text-muted text-[14.5px]">2트랙은 학교 전체 트랙 중에서 고를 수 있어요.</p>
        </div>
        <div className="grid grid-cols-[404px_minmax(0,1fr)] items-start gap-4">
          {/* 목록이 길어도 버튼이 늘 보이게 칸 안에서 스크롤한다 */}
          <div className="sticky top-6 flex max-h-[calc(100dvh-160px)] flex-col rounded-[20px] bg-white px-6 pt-6 pb-6">
            {search}
            {filters}
            {list}
            <div className="flex-none pt-4">{button}</div>
          </div>
          {panel && (
            <TrackDetailPanel
              key={panel.id}
              unitId={panel.id}
              action={{ label: "2트랙으로 선택", onClick: () => choose(panel) }}
              className="sticky top-6 max-h-[calc(100dvh-160px)]"
            />
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col">
      <SubHeader title="트랙 찾기" onBack={onBack} />
      <div className="flex flex-col gap-2 px-6 pt-1.5">
        <h2 className="text-[26px] leading-[1.35] font-extrabold tracking-[-0.03em]">
          2트랙으로 바꿔볼
          <br />
          트랙을 골라 주세요
        </h2>
        <p className="text-muted text-[14.5px]">2트랙은 학교 전체 트랙 중에서 고를 수 있어요.</p>
      </div>
      {search}
      {filters}
      {list}
      <BottomBar>{button}</BottomBar>
      <AnimatePresence>
        {detail && (
          <TrackDetailView
            key={detail.id}
            unitId={detail.id}
            action={{ label: "2트랙으로 선택", onClick: () => choose(detail) }}
            onClose={() => setDetail(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
