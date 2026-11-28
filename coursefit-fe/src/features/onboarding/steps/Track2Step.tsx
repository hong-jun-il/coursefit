"use client";

import { useState } from "react";
import { StepLayout } from "@/components/layout/StepLayout";
import { Button, Notice, OptionCard, Tabs } from "@/components/ui";
import { StepStatus } from "../components/StepStatus";
import { UnitBadges } from "../components/UnitBadges";
import { useStepData } from "@/hooks/useStepData";
import { useSubmitStep } from "@/hooks/useSubmitStep";
import type { LinkKind, LinkedUnit, StepProps, Track2View, Unit } from "@/types/onboarding";

type Tab = LinkKind | "all";

const TABS: { id: Tab; label: string }[] = [
  { id: "deepen", label: "깊게" },
  { id: "widen", label: "넓게" },
  { id: "mix", label: "섞기" },
  { id: "all", label: "전체" },
];

const HINTS: Record<Tab, string> = {
  deepen: "전공 심화 · 같은 학부에서 비슷한 분야를 하나 더 해요",
  widen: "단대 내 융합 · 같은 단과대에서 다른 분야를 더해요",
  mix: "단대 간 융합 · 다른 단과대 트랙과 합쳐요",
  all: "학교 전체 트랙에서 직접 찾아요",
};

/** 5a-4, 5a-5, 5b-3 2트랙 후보: 가이드북 연계트랙을 방향별로 보여주고 담는다. */
export function Track2Step({ progress, onBack, onDone }: StepProps) {
  const { data, error } = useStepData<Track2View>("track2");
  const { submit, pending, error: submitError } = useSubmitStep("track2", onDone);
  const [tab, setTab] = useState<Tab | null>(null);
  const [picked, setPicked] = useState<string[] | null>(null);
  if (!data) return <StepStatus error={error} />;

  const selected = picked ?? data.selected;
  const firstFilled = TABS.find((t) => t.id !== "all" && data.groups[t.id as LinkKind].length > 0);
  const active = tab ?? firstFilled?.id ?? "all";
  const list: (Unit | LinkedUnit)[] = active === "all" ? data.all : data.groups[active];
  const multi = data.max > 1;

  const toggle = (id: string) => {
    if (!multi) return setPicked([id]);
    if (selected.includes(id)) return setPicked(selected.filter((s) => s !== id));
    if (selected.length < data.max) setPicked([...selected, id]);
  };

  return (
    <StepLayout
      progress={progress}
      onBack={onBack}
      title={
        data.track1.type === "track"
          ? `${data.track1.name}과\n잘 맞는 2트랙이에요`
          : `${data.track1.name}과\n함께할 제2전공이에요`
      }
      description={
        multi ? `궁금한 조합을 ${data.max}개까지 담아 비교해 보세요.` : "하나를 골라 주세요."
      }
      footer={
        <>
          {submitError && <Notice tone="danger">{submitError}</Notice>}
          <Button
            disabled={pending || selected.length === 0}
            onClick={() => submit({ unit_ids: selected })}
          >
            {multi ? `${selected.length}개 담음 · 다음` : "다음"}
          </Button>
        </>
      }
    >
      <Tabs tabs={TABS} value={active} onChange={setTab} label="2트랙을 고르는 방향" />
      <p className="text-muted text-[13px]">{HINTS[active]}</p>
      {data.day_night_note && <Notice tone="warn">{data.day_night_note}</Notice>}
      <div
        role={multi ? "group" : "radiogroup"}
        aria-label="2트랙 후보"
        className="flex flex-col gap-2.5"
      >
        {list.length === 0 && (
          <p className="bg-surface text-muted rounded-2xl px-4 py-6 text-center text-sm">
            가이드북에 이 방향의 추천이 없어요. 전체 탭에서 찾아보세요.
          </p>
        )}
        {list.map((u) => {
          const on = selected.includes(u.id);
          const career = "career" in u && u.career ? `진로 분야 · ${u.career}` : null;
          return (
            <OptionCard
              key={u.id}
              role={multi ? "checkbox" : "radio"}
              selected={on}
              disabled={multi && !on && selected.length >= data.max}
              onSelect={() => toggle(u.id)}
              title={u.name}
              description={[u.college, career].filter(Boolean).join(" · ")}
              footer={<UnitBadges unit={u} />}
            />
          );
        })}
      </div>
      {active !== "all" && (
        <p className="text-hint text-center text-xs leading-normal">{data.source}</p>
      )}
    </StepLayout>
  );
}
