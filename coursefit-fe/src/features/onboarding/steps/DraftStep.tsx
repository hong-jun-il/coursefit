"use client";

import { StepLayout } from "@/components/layout/StepLayout";
import { Button, Card, Chip, Notice } from "@/components/ui";
import { credits } from "@/utils/format";
import { StepStatus } from "../components/StepStatus";
import { useStepData } from "@/hooks/useStepData";
import { useSubmitStep } from "@/hooks/useSubmitStep";
import type { DraftView, StepProps } from "@/types/onboarding";

/** 3a-4, 5b-4 추천 로드맵: 부족한 요건을 남은 학기에 채운 초안을 보여준다. */
export function DraftStep({ progress, onBack, onDone }: StepProps) {
  const { data, error } = useStepData<DraftView>("draft");
  const { submit, pending, error: submitError } = useSubmitStep("draft", onDone);
  if (!data) return <StepStatus error={error} />;
  const { plan, basis } = data;
  const { graduation } = plan;
  const tracks = [plan.program.track1, plan.program.track2].filter(Boolean).join(" × ");

  return (
    <StepLayout
      progress={progress}
      onBack={onBack}
      title={"졸업요건에 맞춰\n남은 학기를 채워봤어요"}
      description={
        basis.length > 0
          ? `${basis.join(", ")} 기준이에요. 언제든 바꿀 수 있어요.`
          : `${tracks} 기준이에요. 언제든 바꿀 수 있어요.`
      }
      footer={
        <>
          {submitError && <Notice tone="danger">{submitError}</Notice>}
          <Button disabled={pending} onClick={() => submit()}>
            이대로 시작하기
          </Button>
        </>
      }
    >
      <Notice tone={graduation.delayed ? "warn" : "success"}>
        <b>
          {graduation.delayed
            ? `남은 요건을 채우려면 초과학기가 필요해요. ${graduation.year}년 ${graduation.month}월 졸업 예상이에요`
            : `이대로면 ${graduation.year}년 ${graduation.month}월에 졸업할 수 있어요`}
        </b>
      </Notice>
      {plan.terms.map((term) => (
        <Card
          key={term.label}
          title={term.label}
          aside={`${credits(term.credits)}학점${term.points ? ` · ${term.points}P` : ""}`}
        >
          {term.items.length === 0 && <p className="text-muted text-sm">채울 요건이 없어요.</p>}
          <ul className="flex flex-col gap-1.5">
            {term.items.map((item, i) => (
              <li
                key={`${item.name}-${i}`}
                className="flex items-center gap-2 rounded-xl bg-white px-3 py-2.5"
              >
                <Chip size="sm" tone={item.lane === "교과" ? "primary" : "success"}>
                  {item.lane}
                </Chip>
                <span className="flex-1 text-sm font-semibold">
                  {item.name}
                  {item.credits > 0 && (
                    <span className="text-hint font-normal"> · {credits(item.credits)}학점</span>
                  )}
                </span>
                <span className="text-hint text-[11.5px]">{item.reason}</span>
              </li>
            ))}
          </ul>
        </Card>
      ))}
      {plan.warnings.map((w) => (
        <Notice key={w} tone="warn">
          {w}
        </Notice>
      ))}
      <p className="text-hint text-center text-xs leading-normal">{plan.assumption}</p>
    </StepLayout>
  );
}
