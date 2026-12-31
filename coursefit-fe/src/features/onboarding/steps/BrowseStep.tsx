"use client";

import { AnimatePresence } from "motion/react";
import { useState } from "react";
import { StepLayout } from "@/components/layout/StepLayout";
import { Button, Notice, OptionCard } from "@/components/ui";
import { DetailLink } from "@/features/tracks/DetailLink";
import { TrackDetailPanel } from "@/features/tracks/TrackDetailPanel";
import { TrackDetailView } from "@/features/tracks/TrackDetailView";
import { useIsDesktop } from "@/hooks/useIsDesktop";
import { useStepData } from "@/hooks/useStepData";
import { useSubmitStep } from "@/hooks/useSubmitStep";
import type { BrowseView, StepProps } from "@/types/onboarding";
import { cn } from "@/utils/cn";
import { StepStatus } from "../components/StepStatus";
import { UnitBadges } from "../components/UnitBadges";

/**
 * 5a-6 트랙 둘러보기: 1트랙 후보를 3개까지 담는다. 상상력인재학부는 학부로 걸러 볼 수 있다.
 * 데스크톱에서는 마지막으로 누른 트랙의 상세가 오른쪽에 늘 떠 있다 (시안 8k).
 */
export function BrowseStep({ onDone }: StepProps) {
  const { data, error } = useStepData<BrowseView>("browse");
  const { submit, pending, error: submitError } = useSubmitStep("browse", onDone);
  const [picked, setPicked] = useState<string[] | null>(null);
  const [filter, setFilter] = useState<string | null>(null);
  const [detail, setDetail] = useState<string | null>(null);
  // 데스크톱의 오른쪽 판에 보이는 트랙: 마지막으로 누른 카드
  const [focus, setFocus] = useState<string | null>(null);
  const desktop = useIsDesktop();
  if (!data) return <StepStatus error={error} split />;

  const selected = picked ?? data.selected;
  const divisions = [...new Set(data.candidates.map((c) => c.division ?? "기타"))];
  const shown = data.candidates.filter((c) => !filter || (c.division ?? "기타") === filter);
  const toggle = (id: string) => {
    setFocus(id);
    setDetail(null);
    if (selected.includes(id)) return setPicked(selected.filter((s) => s !== id));
    if (selected.length < data.max) setPicked([...selected, id]);
  };
  const pickAction = (id: string) => ({
    label: selected.includes(id) ? "빼기" : "1트랙 후보로 담기",
    disabled: !selected.includes(id) && selected.length >= data.max,
    onClick: () => toggle(id),
  });
  const panelId = detail ?? focus ?? selected[selected.length - 1] ?? shown[0]?.id;

  return (
    <StepLayout
      title={
        data.whole_school
          ? `학교 전체 트랙 ${data.candidates.length}개`
          : `${data.admission_unit} 트랙 ${data.candidates.length}개`
      }
      description={`1트랙 후보를 ${data.max}개까지 담을 수 있어요.`}
      aside={
        desktop && panelId ? (
          <TrackDetailPanel
            key={panelId}
            unitId={panelId}
            action={pickAction(panelId)}
            className="sticky top-6 max-h-[calc(100dvh-152px)]"
          />
        ) : undefined
      }
      footer={
        <>
          {submitError && <Notice tone="danger">{submitError}</Notice>}
          <Button
            disabled={pending || selected.length === 0}
            onClick={() => submit({ unit_ids: selected })}
          >
            {selected.length}개 담음 · 다음
          </Button>
        </>
      }
    >
      {divisions.length > 1 && (
        <div role="group" aria-label="학부로 거르기" className="flex flex-wrap gap-1.5">
          {[null, ...divisions].map((d) => (
            <button
              key={d ?? "all"}
              type="button"
              aria-pressed={filter === d}
              onClick={() => setFilter(d)}
              className={cn(
                "h-9 rounded-full px-3.5 text-[13.5px] font-bold",
                // 데스크톱은 회색 바탕 위라 고르지 않은 단추를 흰 바탕으로 둔다
                filter === d ? "bg-ink text-white" : "bg-surface text-muted lg:bg-white",
              )}
            >
              {d ?? "전체"}
            </button>
          ))}
        </div>
      )}
      {data.day_night_note && <Notice tone="warn">{data.day_night_note}</Notice>}
      <div role="group" aria-label="1트랙 후보" className="flex flex-col gap-2.5">
        {shown.map((c) => {
          const on = selected.includes(c.id);
          return (
            <OptionCard
              key={c.id}
              role="checkbox"
              selected={on}
              disabled={!on && selected.length >= data.max}
              onSelect={() => toggle(c.id)}
              title={c.name}
              description={[data.whole_school ? c.division : null, c.careers.join(", ")]
                .filter(Boolean)
                .join(" · ")}
              footer={<UnitBadges unit={c} />}
              aside={<DetailLink name={c.name} onClick={() => setDetail(c.id)} />}
            />
          );
        })}
      </div>
      <AnimatePresence>
        {detail && !desktop && (
          <TrackDetailView
            key={detail}
            unitId={detail}
            action={pickAction(detail)}
            onClose={() => setDetail(null)}
          />
        )}
      </AnimatePresence>
    </StepLayout>
  );
}
