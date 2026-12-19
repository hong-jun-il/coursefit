"use client";

import { useState } from "react";
import { StepLayout } from "@/components/layout/StepLayout";
import { Button, Card, Notice, OptionCard } from "@/components/ui";
import { useStepData } from "@/hooks/useStepData";
import { useSubmitStep } from "@/hooks/useSubmitStep";
import type { CombosView, LinkedUnit, StepProps, Unit } from "@/types/onboarding";
import { StepStatus } from "../components/StepStatus";
import { UnitBadges } from "../components/UnitBadges";

/** 5a-8 조합 만들기: 담은 1트랙마다 2트랙을 붙여 탐색 로드맵을 만든다. 데스크톱에서는 조합을 한 줄에 나란히 둔다. */
export function CombosStep({ onDone }: StepProps) {
  const { data, error } = useStepData<CombosView>("combos");
  const { submit, pending, error: submitError } = useSubmitStep("combos", onDone);
  const [removed, setRemoved] = useState<string[]>([]);
  const [changed, setChanged] = useState<Record<string, Unit | LinkedUnit>>({});
  const [open, setOpen] = useState<string | null>(null);
  if (!data) return <StepStatus error={error} />;

  const combos = data.combos
    .filter((c) => !removed.includes(c.track1.id))
    .map((c) => ({ ...c, second: changed[c.track1.id] ?? c.track2 }));
  const ready = combos.length > 0 && combos.every((c) => c.second);

  return (
    <StepLayout
      title={`담은 트랙 ${combos.length}개로\n탐색 로드맵을 만들게요`}
      description={
        combos.every((c) => c.recommended)
          ? "2트랙은 트랙가이드북의 추천 1순위를 먼저 붙였어요."
          : "2트랙은 트랙가이드북에 함께 소개된 트랙을 먼저 붙였어요."
      }
      footer={
        <>
          {submitError && <Notice tone="danger">{submitError}</Notice>}
          <Button
            disabled={pending || !ready}
            onClick={() =>
              submit({
                combos: combos.map((c) => ({ track1: c.track1.id, track2: c.second!.id })),
              })
            }
          >
            탐색 로드맵 {combos.length}개 만들기
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3 lg:grid lg:auto-cols-fr lg:grid-flow-col lg:items-start lg:gap-4">
        {combos.map((c) => {
          const isDefault = !changed[c.track1.id];
          const choices = (c.options.length > 0 ? c.options : data.all).filter(
            (u) => u.id !== c.track1.id,
          );
          const second = c.second;
          return (
            <Card
              key={c.track1.id}
              tone="outline"
              title={c.label}
              aside={
                combos.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setRemoved([...removed, c.track1.id])}
                    className="text-muted min-h-11 px-1 text-[13px] font-semibold"
                  >
                    빼기
                  </button>
                )
              }
            >
              <div className="grid grid-cols-2 gap-2">
                <div className="bg-surface flex flex-col gap-1 rounded-xl px-3 py-2.5">
                  <span className="text-muted text-xs">1트랙</span>
                  <span className="text-sm font-bold">{c.track1.name}</span>
                </div>
                <div className="bg-primary-soft flex flex-col gap-1 rounded-xl px-3 py-2.5">
                  <span className="text-primary-strong text-xs">
                    2트랙{c.recommended && isDefault ? " · 추천 1순위" : ""}
                  </span>
                  <span className="text-sm font-bold">{second?.name ?? "골라 주세요"}</span>
                  <button
                    type="button"
                    aria-expanded={open === c.track1.id}
                    onClick={() => setOpen(open === c.track1.id ? null : c.track1.id)}
                    className="text-primary-strong self-start py-1 text-[13px] font-semibold"
                  >
                    바꾸기 ›
                  </button>
                </div>
              </div>
              {second && "career" in second && second.career && (
                <p className="text-muted text-[13.5px]">진로 분야 · {second.career}</p>
              )}
              {second && <UnitBadges unit={second} />}
              {open === c.track1.id && (
                <div
                  role="radiogroup"
                  aria-label={`${c.label} 2트랙`}
                  className="flex flex-col gap-2"
                >
                  {choices.map((u) => (
                    <OptionCard
                      key={u.id}
                      selected={second?.id === u.id}
                      onSelect={() => {
                        setChanged({ ...changed, [c.track1.id]: u });
                        setOpen(null);
                      }}
                      title={u.name}
                      description={u.college}
                    />
                  ))}
                </div>
              )}
            </Card>
          );
        })}
      </div>
      <p className="text-hint text-center text-xs leading-normal">
        2트랙은 로드맵에서 언제든 바꿀 수 있어요. 실제 트랙은 2학년에 올라갈 때 정해요.
      </p>
    </StepLayout>
  );
}
