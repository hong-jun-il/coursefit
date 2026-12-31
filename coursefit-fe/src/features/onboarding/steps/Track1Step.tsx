"use client";

import { AnimatePresence } from "motion/react";
import { useState } from "react";
import { StepLayout } from "@/components/layout/StepLayout";
import { Button, Chip, Notice, OptionCard } from "@/components/ui";
import { DetailLink } from "@/features/tracks/DetailLink";
import { TrackDetailPanel } from "@/features/tracks/TrackDetailPanel";
import { TrackDetailView } from "@/features/tracks/TrackDetailView";
import { useIsDesktop } from "@/hooks/useIsDesktop";
import { useStepData } from "@/hooks/useStepData";
import { useSubmitStep } from "@/hooks/useSubmitStep";
import type { StepProps, Track1View, TrackCard } from "@/types/onboarding";
import { withRo } from "@/utils/korean";
import { StepStatus } from "../components/StepStatus";
import { UnitBadges } from "../components/UnitBadges";

/** 화면 제목. 하고 싶은 일로 찾았는데 1트랙으로 고를 수 있는 것이 없으면 소속 트랙에서 고르게 한다 */
function titleOf(data: Track1View): string {
  if (data.mode === "test") return "관심 분야에 맞는\n1트랙 후보예요";
  if (data.mode === "grades") return "아래 우선순위로\n전공트랙을 추천해요";
  return data.candidates.length > 0
    ? `${withRo(data.job ?? "")}\n이어지는 트랙이에요`
    : `1트랙은 ${data.scope}에서\n골라 주세요`;
}

/**
 * 1b-4, 1c-2, 1f-3 1트랙 후보: 테스트 결과나 이수 과목, 하고 싶은 일로 찾은 후보에서 하나를 고른다.
 * 하고 싶은 일로 찾으면(career) 1트랙으로 고를 수 없는 다른 학부의 트랙도 2트랙으로 함께 보여준다.
 * 데스크톱에서는 고른 트랙(또는 "자세히"를 누른 트랙)의 상세가 오른쪽에 늘 떠 있다 (시안 8k).
 */
export function Track1Step({ onDone }: StepProps) {
  const { data, error } = useStepData<Track1View>("track1");
  const { submit, pending, error: submitError } = useSubmitStep("track1", onDone);
  const [picked, setPicked] = useState<string | null>(null);
  const [showRest, setShowRest] = useState(false);
  const [detail, setDetail] = useState<string | null>(null);
  const desktop = useIsDesktop();
  if (!data) return <StepStatus error={error} split />;

  const selected = picked ?? data.selected;
  const chosen = [...data.candidates, ...data.rest].find((c) => c.id === selected);
  const wholeSchool = data.scope === "학교 전체 학부";
  const byCareer = data.mode === "career";
  // 그 일로 이어지는 트랙이 소속 학부에 없으면 나머지를 바로 펼친다
  const restOpen = showRest || (byCareer && data.candidates.length === 0);
  // 데스크톱의 오른쪽 판에 보이는 트랙: "자세히"를 누른 것, 없으면 고른 것, 그것도 없으면 첫 후보
  const panelId =
    detail ?? selected ?? data.candidates[0]?.id ?? data.rest[0]?.id ?? data.others?.[0]?.id;
  const canPick = (id: string | null | undefined) =>
    [...data.candidates, ...data.rest].some((c) => c.id === id);
  const pickAction = (id: string) =>
    canPick(id)
      ? {
          label: "1트랙으로 선택",
          onClick: () => {
            setPicked(id);
            setDetail(null);
          },
        }
      : undefined;
  const description = {
    career: undefined,
    test: wholeSchool ? undefined : `${data.scope} 중에서 골랐어요.`,
    grades: `1트랙은 ${data.scope.replace(" 트랙", "")} 중에서 골라요.`,
  }[data.mode];

  /** 후보 카드의 설명 줄. 시안 문장에 맞춘다: "진취형과 잘 맞아요. 마케팅 관리자, …로 이어져요." */
  const explain = (c: TrackCard) => {
    if (data.mode === "grades") return c.reasons.join(" · ");
    if (byCareer) return c.careers.join(", ");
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
      onSelect={() => {
        setPicked(c.id);
        setDetail(null);
      }}
      leading={
        rank ? (
          <span className="border-line text-muted flex-none rounded-md border bg-white px-[7px] py-0.5 text-xs font-bold">
            {rank}순위
          </span>
        ) : undefined
      }
      title={c.name}
      description={explain(c) || undefined}
      footer={<UnitBadges unit={c} />}
      aside={<DetailLink name={c.name} onClick={() => setDetail(c.id)} />}
    />
  );

  const others = data.others && data.others.length > 0 && (
    <section className="flex flex-col gap-2 pt-2">
      <h2 className="text-muted text-sm font-bold">2트랙으로 함께 들을 수 있어요</h2>
      <ul className="-mx-2 flex flex-col gap-2 lg:mx-0">
        {data.others.map((c) => (
          <li
            key={c.id}
            className="bg-surface flex min-h-[60px] items-center gap-3 rounded-2xl px-[18px] py-2 lg:bg-white/60"
          >
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-[15px] font-bold">{c.name}</span>
              <span className="text-muted text-[13px] break-keep">{c.careers.join(", ")}</span>
            </span>
            <DetailLink name={c.name} onClick={() => setDetail(c.id)} />
          </li>
        ))}
      </ul>
    </section>
  );

  return (
    <StepLayout
      title={titleOf(data)}
      description={description}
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
            disabled={pending || !selected}
            onClick={() => selected && submit({ unit_id: selected })}
          >
            {chosen ? `${withRo(chosen.name)} 2트랙 찾기` : "1트랙을 골라 주세요"}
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
      {/* 그 일로 이어지는 트랙이 소속 학부에 없으면 2트랙으로 들을 수 있는 것부터 보여준다 */}
      {data.candidates.length === 0 && others}
      {byCareer && (
        <h2 className="text-muted -mb-1 text-sm font-bold">
          {wholeSchool ? "1트랙" : `1트랙 · ${data.scope}`}
        </h2>
      )}
      <div
        role="radiogroup"
        aria-label="1트랙 후보"
        // 후보 카드는 제목보다 양쪽으로 8px씩 넓다 (시안의 목록 여백 16px)
        className="-mx-2 flex flex-col gap-2 lg:mx-0"
      >
        {data.candidates.map((c, i) => card(c, byCareer ? undefined : i + 1))}
        {restOpen && data.rest.map((c) => card(c))}
      </div>
      {data.rest.length > 0 && !(byCareer && data.candidates.length === 0) && (
        <Button variant="link" onClick={() => setShowRest(!showRest)}>
          {showRest
            ? "접기"
            : wholeSchool
              ? "다른 학부 트랙 더 보기 ›"
              : `나머지 ${data.rest.length}개 트랙 보기 ›`}
        </Button>
      )}
      {data.candidates.length > 0 && others}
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
