"use client";

import { StepLayout } from "@/components/layout/StepLayout";
import { Button, Card, Chip, Notice } from "@/components/ui";
import { credits } from "@/utils/format";
import { StepStatus } from "../components/StepStatus";
import { useStepData } from "@/hooks/useStepData";
import { useSubmitStep } from "@/hooks/useSubmitStep";
import type { AnalysisView, StepProps } from "@/types/onboarding";

/** 5b-1 이수내역 분석: 1학년 기록 중 트랙 추천에 쓴 것을 보여준다. */
export function AnalysisStep({ progress, onBack, onDone }: StepProps) {
  const { data, error } = useStepData<AnalysisView>("analysis");
  const { submit, pending, error: submitError } = useSubmitStep("analysis", onDone);
  if (!data) return <StepStatus error={error} />;

  return (
    <StepLayout
      progress={progress}
      onBack={onBack}
      title={
        <>
          1학년 동안{"\n"}
          <span className="text-primary">
            {data.counts.courses}과목 · {credits(data.counts.credits)}학점
          </span>
          을 들었어요
        </>
      }
      description="이 중에서 트랙 추천에 쓴 기록이에요."
      footer={
        <>
          {submitError && <Notice tone="danger">{submitError}</Notice>}
          <Button disabled={pending} onClick={() => submit()}>
            추천 트랙 보기
          </Button>
        </>
      }
    >
      <Card>
        <ul className="flex flex-col gap-3">
          {data.evidence.map((e) => (
            <li key={e.name} className="flex items-center gap-2">
              <span className="flex-1 text-[15px] font-semibold">{e.name}</span>
              <Chip size="sm" tone="neutral">
                {e.tag}
              </Chip>
              <span className="text-success-deep w-16 text-right text-sm font-bold">{e.value}</span>
            </li>
          ))}
        </ul>
      </Card>
      {data.condition_note && <Notice tone="warn">{data.condition_note}</Notice>}
    </StepLayout>
  );
}
