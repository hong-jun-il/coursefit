"use client";

import { useState } from "react";
import { StepLayout } from "@/components/layout/StepLayout";
import { Button, Notice, OptionCard } from "@/components/ui";
import { useStepData } from "@/hooks/useStepData";
import { useSubmitStep } from "@/hooks/useSubmitStep";
import type { CareerView, StepProps } from "@/types/onboarding";
import { StepStatus } from "../components/StepStatus";

const UNKNOWN = "unknown";

/** 1f-1 직군 고르기: 하나를 고르거나, 모르겠으면 테스트로 넘어간다. */
export function CareerStep({ onDone }: StepProps) {
  const { data, error } = useStepData<CareerView>("career");
  const { submit, pending, error: submitError } = useSubmitStep("career", onDone);
  const [picked, setPicked] = useState<string | null>(null);
  if (!data) return <StepStatus error={error} />;
  const selected = picked ?? (data.unknown ? UNKNOWN : data.selected);

  return (
    <StepLayout
      title="어떤 일을 해보고 싶나요?"
      footer={
        <>
          {submitError && <Notice tone="danger">{submitError}</Notice>}
          <Button
            disabled={pending || !selected}
            onClick={() =>
              selected && submit(selected === UNKNOWN ? { unknown: true } : { field: selected })
            }
          >
            다음
          </Button>
        </>
      }
    >
      <div
        role="radiogroup"
        aria-label="하고 싶은 일"
        className="flex flex-col gap-2.5 lg:grid lg:grid-cols-3 lg:gap-4"
      >
        {data.fields.map((f) => (
          <OptionCard
            big
            key={f.id}
            selected={selected === f.id}
            onSelect={() => setPicked(f.id)}
            title={f.label}
            description={f.sub}
          />
        ))}
        <OptionCard
          big
          selected={selected === UNKNOWN}
          onSelect={() => setPicked(UNKNOWN)}
          title="아직 모르겠어요"
          description="테스트로 찾아드릴게요"
        />
      </div>
    </StepLayout>
  );
}
