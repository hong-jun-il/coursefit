"use client";

import { useState } from "react";
import { StepLayout } from "@/components/layout/StepLayout";
import { Button, Chip, Notice, OptionCard } from "@/components/ui";
import { useStepData } from "@/hooks/useStepData";
import { useSubmitStep } from "@/hooks/useSubmitStep";
import type { DirectionView, LinkKind, StepProps } from "@/types/onboarding";
import { StepStatus } from "../components/StepStatus";

/** 5a-4 2트랙 방향: 깊게(전공 심화) · 넓게(전공 확대) · 섞기(전공 융합) 중 하나를 고른다. */
export function DirectionStep({ onDone }: StepProps) {
  const { data, error } = useStepData<DirectionView>("direction");
  const { submit, pending, error: submitError } = useSubmitStep("direction", onDone);
  const [picked, setPicked] = useState<LinkKind | null>(null);
  if (!data) return <StepStatus error={error} />;
  const selected = picked ?? data.selected;
  const second = data.track1.type === "track" ? "2트랙" : "제2전공";

  return (
    <StepLayout
      title={`${second}은 어떤 방향으로\n고르고 싶나요?`}
      description="방향을 정하면 학교 전체 트랙 중 후보를 줄여드려요."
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
        className="flex flex-col gap-2.5"
      >
        {data.options.map((o) => (
          <OptionCard
            key={o.id}
            selected={selected === o.id}
            onSelect={() => setPicked(o.id)}
            title={
              <>
                {o.label}{" "}
                <Chip size="sm" tone="neutral">
                  {o.tag}
                </Chip>
              </>
            }
            description={o.desc}
            footer={
              o.examples.length > 0 && (
                <span className="text-hint mt-0.5 text-[13px]">예: {o.examples.join(", ")}</span>
              )
            }
          />
        ))}
      </div>
      {data.source && <p className="text-hint text-center text-xs leading-normal">{data.source}</p>}
    </StepLayout>
  );
}
