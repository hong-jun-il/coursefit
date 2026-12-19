"use client";

import { useState } from "react";
import { StepLayout } from "@/components/layout/StepLayout";
import { Button, Notice, OptionCard } from "@/components/ui";
import { useStepData } from "@/hooks/useStepData";
import { useSubmitStep } from "@/hooks/useSubmitStep";
import type { DirectionView, LinkKind, StepProps } from "@/types/onboarding";
import { StepStatus } from "../components/StepStatus";

/** 1b-5 2트랙 방향: 전공심화 · 전공확대 · 전공융합 중 하나를 고른다. */
export function DirectionStep({ onDone }: StepProps) {
  const { data, error } = useStepData<DirectionView>("direction");
  const { submit, pending, error: submitError } = useSubmitStep("direction", onDone);
  const [picked, setPicked] = useState<LinkKind | null>(null);
  if (!data) return <StepStatus error={error} />;
  const selected = picked ?? data.selected;
  const second = data.track1.type === "track" ? "2트랙" : "제2전공";

  return (
    <StepLayout
      title={`${second} 방향을 골라요`}
      footer={
        <>
          {submitError && <Notice tone="danger">{submitError}</Notice>}
          <Button
            disabled={pending || !selected}
            onClick={() => selected && submit({ direction: selected })}
          >
            다음
          </Button>
        </>
      }
    >
      <div
        role="radiogroup"
        aria-label={`${second}을 고르는 방향`}
        className="flex flex-col gap-2.5 lg:grid lg:grid-cols-3 lg:gap-4"
      >
        {data.options.map((o) => (
          <OptionCard
            big
            key={o.id}
            selected={selected === o.id}
            onSelect={() => setPicked(o.id)}
            title={<span className="text-lg font-extrabold">{o.label}</span>}
            footer={
              <>
                <span className="text-ink text-sm">{o.desc}</span>
                {o.examples.length > 0 && (
                  <span className="text-hint text-[13px]">예: {o.examples.join(", ")}</span>
                )}
              </>
            }
          />
        ))}
      </div>
    </StepLayout>
  );
}
