"use client";

import { useState } from "react";
import { StepLayout } from "@/components/layout/StepLayout";
import { Button, Chip, Notice, OptionCard } from "@/components/ui";
import { useStepData } from "@/hooks/useStepData";
import { useSubmitStep } from "@/hooks/useSubmitStep";
import type { StepProps, Track1View, TrackCard } from "@/types/onboarding";
import { withRo } from "@/utils/korean";
import { StepStatus } from "../components/StepStatus";
import { UnitBadges } from "../components/UnitBadges";

const TITLES: Record<Track1View["mode"], string> = {
  test: "관심 분야에 맞는\n1트랙 후보예요",
  grades: "들은 과목으로 보면\n이 순서로 잘 맞아요",
};

/** 5a-3, 5b-2, 5c-2 1트랙 후보: 테스트 결과나 이수 과목으로 줄 세운 후보에서 하나를 고른다. */
export function Track1Step({ onDone }: StepProps) {
  const { data, error } = useStepData<Track1View>("track1");
  const { submit, pending, error: submitError } = useSubmitStep("track1", onDone);
  const [picked, setPicked] = useState<string | null>(null);
  const [showRest, setShowRest] = useState(false);
  if (!data) return <StepStatus error={error} />;

  const selected = picked ?? data.selected;
  const chosen = [...data.candidates, ...data.rest].find((c) => c.id === selected);
  const wholeSchool = data.scope === "학교 전체 학부";
  const description = {
    test: wholeSchool ? "학부 구분 없이 학교 전체에서 골랐어요." : `${data.scope} 중에서 골랐어요.`,
    grades: `1트랙은 ${data.scope.replace(" 트랙", "")} 중에서 골라요. 1학년 과목만으로는 구분이 어려워서 비교과 기록을 함께 봤어요.`,
  }[data.mode];

  /** 후보 카드의 설명 줄. 시안 문장에 맞춘다: "진취형과 잘 맞아요. 마케팅 관리자, …로 이어져요." */
  const explain = (c: TrackCard) => {
    if (data.mode === "grades") return c.reasons.join(" · ");
    const careers = c.careers.length
      ? `${[...c.careers.slice(0, -1), withRo(c.careers[c.careers.length - 1])].join(", ")} 이어져요.`
      : "";
    const fit = c.reasons.map((r) => `${r}.`).join(" ");
    return [wholeSchool ? c.division : null, [fit, careers].filter(Boolean).join(" ")]
      .filter(Boolean)
      .join(" · ");
  };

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
      description={explain(c) || undefined}
      footer={<UnitBadges unit={c} />}
    />
  );

  return (
    <StepLayout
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
        {data.candidates.map((c, i) => card(c, i + 1))}
        {showRest && data.rest.map((c) => card(c))}
      </div>
      {data.rest.length > 0 && (
        <Button variant="text" onClick={() => setShowRest(!showRest)}>
          {showRest
            ? "접기"
            : wholeSchool
              ? "다른 학부 트랙 더 보기 ›"
              : `나머지 ${data.rest.length}개 트랙 보기 ›`}
        </Button>
      )}
      {data.mode === "test" && (
        <p className="text-hint text-center text-xs leading-normal">
          {wholeSchool && chosen?.division
            ? `고르면 ${chosen.division} 소속이 돼요 · 간이 테스트 결과예요`
            : `간이 테스트 결과예요. ${data.interest_note}`}
        </p>
      )}
    </StepLayout>
  );
}
