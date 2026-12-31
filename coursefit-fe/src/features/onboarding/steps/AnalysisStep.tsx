"use client";

import { StepLayout } from "@/components/layout/StepLayout";
import { Button, Card, Notice } from "@/components/ui";
import { useIsDesktop } from "@/hooks/useIsDesktop";
import { useStepData } from "@/hooks/useStepData";
import { useSubmitStep } from "@/hooks/useSubmitStep";
import type { AnalysisView, StepProps } from "@/types/onboarding";
import { credits } from "@/utils/format";
import { cn } from "@/utils/cn";
import { ResultLayout } from "../components/ResultLayout";
import { StepStatus } from "../components/StepStatus";
import { TakenBoard } from "../components/TakenBoard";

/** 5b-1 이수내역 분석: 1학년 기록 중 트랙 추천에 쓴 것을 보여준다. 데스크톱에서는 길 그림 아래에 들은 과목 전체를 학기별로 보여준다. */
export function AnalysisStep({ onDone }: StepProps) {
  const { data, error } = useStepData<AnalysisView>("analysis");
  const { submit, pending, error: submitError } = useSubmitStep("analysis", onDone);
  const desktop = useIsDesktop();
  if (!data) return <StepStatus error={error} />;

  const title = (
    <>
      1학년 동안{"\n"}
      <span className="text-primary">
        {data.counts.courses}과목 · {credits(data.counts.credits)}학점
      </span>
      을 들었어요
    </>
  );
  const footer = (
    <>
      {submitError && <Notice tone="danger">{submitError}</Notice>}
      <Button disabled={pending} onClick={() => submit()}>
        추천 트랙 보기
      </Button>
    </>
  );

  if (desktop && data.student && data.terms) {
    return (
      <ResultLayout title={title} student={data.student} footer={footer}>
        <TakenBoard terms={data.terms} />
      </ResultLayout>
    );
  }

  return (
    <StepLayout title={title} footer={footer}>
      <Card>
        <ul className="flex flex-col gap-3">
          {data.evidence.map((e) => (
            <li key={e.name} className="flex items-center gap-2.5">
              <span className="flex-1 text-[15px] font-semibold">{e.name}</span>
              <span
                className={cn(
                  "flex-none rounded-md px-2 py-[3px] text-xs font-bold",
                  e.tag === "전공기초"
                    ? "bg-primary-soft text-primary-strong"
                    : "text-muted bg-white",
                )}
              >
                {e.tag}
              </span>
              <span className="text-success-deep min-w-[30px] text-right text-[15px] font-extrabold">
                {e.value}
              </span>
            </li>
          ))}
        </ul>
      </Card>
    </StepLayout>
  );
}
