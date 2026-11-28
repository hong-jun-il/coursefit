"use client";

import { useState } from "react";
import { StepLayout } from "@/components/layout/StepLayout";
import { Button, Chip, Notice, OptionCard } from "@/components/ui";
import { StepStatus } from "../components/StepStatus";
import { UnitBadges } from "../components/UnitBadges";
import { useStepData } from "@/hooks/useStepData";
import { useSubmitStep } from "@/hooks/useSubmitStep";
import type { StepProps, Track1View, TrackCard } from "@/types/onboarding";

const TITLES: Record<Track1View["mode"], string> = {
  test: "관심 분야에 맞는\n1트랙 후보예요",
  grades: "들은 과목으로 보면\n이 순서로 잘 맞아요",
  browse: "1트랙을\n골라 주세요",
};

/** 5a-3, 5a-6, 5b-2, 5c-2 1트랙 후보: 테스트·이수 과목·직접 둘러보기 중 하나로 줄 세운다. */
export function Track1Step({ progress, onBack, onDone }: StepProps) {
  const { data, error } = useStepData<Track1View>("track1");
  const { submit, pending, error: submitError } = useSubmitStep("track1", onDone);
  const [picked, setPicked] = useState<string | null>(null);
  const [showRest, setShowRest] = useState(false);
  if (!data) return <StepStatus error={error} />;

  const selected = picked ?? data.selected;
  const all = [...data.candidates, ...data.rest];
  const chosen = all.find((c) => c.id === selected);
  const ranked = data.mode !== "browse";
  // 여러 학부의 트랙을 둘러볼 때(상상력인재학부)는 학부별로 묶어 보여준다.
  const divisions = [...new Set(data.candidates.map((c) => c.division ?? "기타"))];
  const grouped = !ranked && divisions.length > 1;
  const description = {
    test: `${data.scope} 중에서 골랐어요.`,
    grades: "1학년 과목만으로는 구분이 어려워서 비교과 기록을 함께 봤어요.",
    browse: `${data.scope} 중에서 하나를 골라요.`,
  }[data.mode];

  const card = (c: TrackCard, rank?: number) => (
    <OptionCard
      key={c.id}
      selected={selected === c.id}
      onSelect={() => setPicked(c.id)}
      leading={
        rank ? (
          <span className="bg-surface text-muted flex-none rounded-md px-1.5 py-0.5 text-xs font-bold">
            {rank}순위
          </span>
        ) : undefined
      }
      title={c.name}
      description={
        [grouped ? null : c.division, ...c.reasons, c.careers.join(", ")]
          .filter(Boolean)
          .join(" · ") || undefined
      }
      footer={<UnitBadges unit={c} />}
    />
  );

  return (
    <StepLayout
      progress={progress}
      onBack={onBack}
      title={TITLES[data.mode]}
      description={description}
      footer={
        <>
          {submitError && <Notice tone="danger">{submitError}</Notice>}
          <Button
            disabled={pending || !selected}
            onClick={() => selected && submit({ unit_id: selected })}
          >
            {chosen ? `${chosen.name}으로 2트랙 찾기` : "1트랙을 골라 주세요"}
          </Button>
        </>
      }
    >
      {data.types.length > 0 && (
        <ul className="flex flex-col gap-2">
          {data.types.map((t) => (
            <li key={t.code} className="flex items-center gap-2">
              <Chip>
                {t.label} {t.code}
              </Chip>
              <span className="text-muted text-[13.5px]">{t.desc}</span>
            </li>
          ))}
        </ul>
      )}
      {data.day_night_note && <Notice tone="warn">{data.day_night_note}</Notice>}
      <div role="radiogroup" aria-label="1트랙 후보" className="flex flex-col gap-2.5">
        {grouped
          ? divisions.map((division) => (
              <section key={division} className="flex flex-col gap-2.5 pt-2 first:pt-0">
                <h2 className="text-[15px] font-bold">{division}</h2>
                {data.candidates.filter((c) => c.division === division).map((c) => card(c))}
              </section>
            ))
          : data.candidates.map((c, i) => card(c, ranked ? i + 1 : undefined))}
        {showRest && data.rest.map((c) => card(c))}
      </div>
      {data.rest.length > 0 && (
        <Button variant="text" onClick={() => setShowRest(!showRest)}>
          {showRest ? "접기" : `나머지 ${data.rest.length}개 트랙 보기`}
        </Button>
      )}
      {data.mode === "test" && (
        <p className="text-hint text-center text-xs leading-normal">{data.interest_note}</p>
      )}
    </StepLayout>
  );
}
