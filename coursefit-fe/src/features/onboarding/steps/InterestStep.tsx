"use client";

import { useState } from "react";
import { StepLayout } from "@/components/layout/StepLayout";
import { Button, Notice, OptionCard } from "@/components/ui";
import { StepStatus } from "../components/StepStatus";
import { useStepData } from "@/hooks/useStepData";
import { useSubmitStep } from "@/hooks/useSubmitStep";
import type { InterestView, StepProps } from "@/types/onboarding";

/** 3a-3 희망 진로: 분야를 여러 개 고르거나, 모르겠으면 테스트로 넘어간다. */
export function InterestStep({ progress, onBack, onDone }: StepProps) {
  const { data, error } = useStepData<InterestView>("interest");
  const { submit, pending, error: submitError } = useSubmitStep("interest", onDone);
  const [picked, setPicked] = useState<string[] | null>(null);
  const [unknown, setUnknown] = useState<boolean | null>(null);
  if (!data) return <StepStatus error={error} />;
  const fields = picked ?? data.selected;
  const dontKnow = unknown ?? data.unknown;

  const toggle = (id: string) => {
    setUnknown(false);
    setPicked(fields.includes(id) ? fields.filter((f) => f !== id) : [...fields, id]);
  };

  return (
    <StepLayout
      progress={progress}
      onBack={onBack}
      title="어떤 일을 해보고 싶나요?"
      description="여러 개 고를 수 있어요."
      footer={
        <>
          {submitError && <Notice tone="danger">{submitError}</Notice>}
          <Button
            disabled={pending || (fields.length === 0 && !dontKnow)}
            onClick={() => submit({ fields: dontKnow ? [] : fields, unknown: dontKnow })}
          >
            다음
          </Button>
        </>
      }
    >
      <div role="group" aria-label="희망 분야" className="flex flex-col gap-2.5">
        {data.fields.map((f) => (
          <OptionCard
            key={f.id}
            role="checkbox"
            selected={!dontKnow && fields.includes(f.id)}
            onSelect={() => toggle(f.id)}
            title={f.label}
            description={f.sub}
          />
        ))}
        <OptionCard
          role="checkbox"
          selected={dontKnow}
          onSelect={() => {
            setUnknown(!dontKnow);
            setPicked([]);
          }}
          title="아직 모르겠어요"
          description="1분 테스트로 찾아드릴게요"
        />
      </div>
    </StepLayout>
  );
}
