"use client";

import { AnimatePresence } from "motion/react";
import { useState } from "react";
import { StepLayout } from "@/components/layout/StepLayout";
import { Button, Notice, OptionCard, Tabs } from "@/components/ui";
import { DetailLink } from "@/features/tracks/DetailLink";
import { TrackDetailView } from "@/features/tracks/TrackDetailView";
import { useStepData } from "@/hooks/useStepData";
import { useSubmitStep } from "@/hooks/useSubmitStep";
import type { LinkKind, LinkedUnit, StepProps, Track2View, Unit } from "@/types/onboarding";
import { shortUnitName } from "@/utils/korean";
import { StepStatus } from "../components/StepStatus";
import { UnitBadges } from "../components/UnitBadges";

const TABS: { id: LinkKind; label: string }[] = [
  { id: "deepen", label: "깊게" },
  { id: "widen", label: "넓게" },
  { id: "mix", label: "섞기" },
];

const career = (u: Unit | LinkedUnit) => ("career" in u ? u.career : null);

/**
 * 2트랙 후보. 갈래에 따라 모양이 둘이다.
 * - 5a-5 (새내기 등): 앞에서 고른 방향의 후보를 번호 순으로 보여주고 여러 개를 담는다.
 * - 5b-3 (1학년 수료): 깊게·넓게·섞기 탭을 바꿔 보며 하나를 고른다.
 */
export function Track2Step({ onDone }: StepProps) {
  const { data, error } = useStepData<Track2View>("track2");
  const { submit, pending, error: submitError } = useSubmitStep("track2", onDone);
  const [picked, setPicked] = useState<string[] | null>(null);
  const [tab, setTab] = useState<LinkKind | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [detail, setDetail] = useState<string | null>(null);
  if (!data) return <StepStatus error={error} />;

  const selected = picked ?? data.selected;
  const multi = data.max > 1;
  const isTrack = data.track1.type === "track";
  const title = isTrack
    ? `${data.track1.name}과\n잘 맞는 2트랙이에요`
    : `${data.track1.name}과\n함께할 제2전공이에요`;
  const toggle = (id: string) => {
    if (!multi) return setPicked([id]);
    if (selected.includes(id)) return setPicked(selected.filter((s) => s !== id));
    if (selected.length < data.max) setPicked([...selected, id]);
  };
  const dayNight = data.day_night_note && <Notice tone="warn">{data.day_night_note}</Notice>;

  const inDetail = detail !== null && selected.includes(detail);
  const detailView = (
    <AnimatePresence>
      {detail && (
        <TrackDetailView
          key={detail}
          unitId={detail}
          action={{
            label:
              multi && inDetail ? "선택 취소" : isTrack ? "2트랙으로 선택" : "제2전공으로 선택",
            disabled: multi && !inDetail && selected.length >= data.max,
            onClick: () => {
              toggle(detail);
              setDetail(null);
            },
          }}
          onClose={() => setDetail(null)}
        />
      )}
    </AnimatePresence>
  );

  if (data.mode === "tabs") {
    const active = tab ?? TABS.find((t) => data.groups[t.id].length > 0)?.id ?? "deepen";
    const chosen = [...Object.values(data.groups).flat(), ...data.all].find(
      (u) => u.id === selected[0],
    );
    return (
      <StepLayout
        title={title}
        footer={
          <>
            {submitError && <Notice tone="danger">{submitError}</Notice>}
            <Button disabled={pending || !chosen} onClick={() => submit({ unit_ids: selected })}>
              {chosen
                ? `${shortUnitName(data.track1.name)} × ${shortUnitName(chosen.name)}로 로드맵 만들기`
                : "2트랙을 골라 주세요"}
            </Button>
          </>
        }
      >
        <Tabs tabs={TABS} value={active} onChange={setTab} label="2트랙을 고르는 방향" />
        {dayNight}
        <div role="radiogroup" aria-label="2트랙 후보" className="flex flex-col gap-2.5">
          {data.groups[active].length === 0 && (
            <p className="bg-surface text-muted rounded-2xl px-4 py-6 text-center text-sm">
              가이드북에 이 방향의 추천이 없어요.
            </p>
          )}
          {data.groups[active].map((u) => (
            <OptionCard
              key={u.id}
              selected={selected[0] === u.id}
              onSelect={() => toggle(u.id)}
              title={u.name}
              description={career(u) ?? u.college}
              footer={<UnitBadges unit={u} />}
              aside={<DetailLink name={u.name} onClick={() => setDetail(u.id)} />}
            />
          ))}
        </div>
        {active !== "mix" && data.groups.mix.length > 0 && (
          <section className="flex flex-col gap-1 pt-2">
            <h2 className="text-muted text-[13.5px] font-bold">다른 단과대 트랙과 융합하기</h2>
            {data.groups.mix.map((u) => (
              <button
                key={u.id}
                type="button"
                role="radio"
                aria-checked={selected[0] === u.id}
                onClick={() => toggle(u.id)}
                className="border-line flex min-h-11 items-center justify-between gap-3 border-b py-2.5 text-left"
              >
                <span
                  className={
                    selected[0] === u.id
                      ? "text-primary-strong text-[15px] font-bold"
                      : "text-[15px] font-bold"
                  }
                >
                  {u.name}
                </span>
                <span className="text-hint text-[13px]">{u.career}</span>
              </button>
            ))}
          </section>
        )}
        {detailView}
      </StepLayout>
    );
  }

  const direction = data.direction ?? "mix";
  // 하고 싶은 일로 찾은 학생은 방향을 고르지 않는다. 그 일로 이어지는 트랙부터 한 목록으로 보여준다
  const list = data.career ?? data.groups[direction];
  const card = (u: Unit | LinkedUnit) => {
    const on = selected.includes(u.id);
    return (
      <OptionCard
        key={u.id}
        role={multi ? "checkbox" : "radio"}
        selected={on}
        disabled={multi && !on && selected.length >= data.max}
        onSelect={() => toggle(u.id)}
        title={u.name}
        description={career(u) ?? u.college}
        footer={<UnitBadges unit={u} />}
        aside={<DetailLink name={u.name} onClick={() => setDetail(u.id)} />}
      />
    );
  };
  const listed = new Set(list.map((u) => u.id));

  return (
    <StepLayout
      title={title}
      description={multi ? "궁금한 조합을 담아 비교해 보세요." : "하나를 골라 주세요."}
      footer={
        <>
          {submitError && <Notice tone="danger">{submitError}</Notice>}
          <Button
            disabled={pending || selected.length === 0}
            onClick={() => submit({ unit_ids: selected })}
          >
            {multi ? `탐색 로드맵 ${selected.length}개 만들기` : "다음"}
          </Button>
        </>
      }
    >
      {dayNight}
      <div
        role={multi ? "group" : "radiogroup"}
        aria-label="2트랙 후보"
        className="flex flex-col gap-2.5"
      >
        {list.length === 0 && !showAll && (
          <p className="bg-surface text-muted rounded-2xl px-4 py-6 text-center text-sm">
            가이드북에 이 방향의 추천이 없어요. 아래에서 직접 찾아보세요.
          </p>
        )}
        {list.map((u) => card(u))}
        {showAll && data.all.filter((u) => !listed.has(u.id)).map((u) => card(u))}
      </div>
      <Button variant="text" onClick={() => setShowAll(!showAll)}>
        {showAll ? "추천 후보만 보기" : "학교 전체 트랙에서 직접 찾기 ›"}
      </Button>
      {detailView}
    </StepLayout>
  );
}
