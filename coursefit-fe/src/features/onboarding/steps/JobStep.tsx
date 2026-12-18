"use client";

import { useState } from "react";
import { StepLayout } from "@/components/layout/StepLayout";
import { Button, Notice, OptionCard } from "@/components/ui";
import { useStepData } from "@/hooks/useStepData";
import { useSubmitStep } from "@/hooks/useSubmitStep";
import type { JobView, StepProps } from "@/types/onboarding";
import { StepStatus } from "../components/StepStatus";

/** 1f-2 하는 일 고르기: 고른 직군에서 끌리는 일 하나를 고른다. */
export function JobStep({ onDone }: StepProps) {
  const { data, error } = useStepData<JobView>("job");
  const { submit, pending, error: submitError } = useSubmitStep("job", onDone);
  const [picked, setPicked] = useState<string | null>(null);
  if (!data) return <StepStatus error={error} />;
  const selected = picked ?? data.selected;

  return (
    <StepLayout
      title={`${data.field}에서\n끌리는 일을 골라 주세요`}
      footer={
        <>
          {submitError && <Notice tone="danger">{submitError}</Notice>}
          <Button
            disabled={pending || !selected}
            onClick={() => selected && submit({ job: selected })}
          >
            트랙 보기
          </Button>
        </>
      }
    >
      <div
        role="radiogroup"
        aria-label="하는 일"
        className="flex flex-col gap-2 lg:grid lg:grid-cols-3 lg:gap-4"
      >
        {data.jobs.map((job) => (
          <OptionCard
            big
            key={job.id}
            selected={selected === job.id}
            onSelect={() => setPicked(job.id)}
            title={job.label}
            description={job.sub}
          />
        ))}
      </div>
    </StepLayout>
  );
}
