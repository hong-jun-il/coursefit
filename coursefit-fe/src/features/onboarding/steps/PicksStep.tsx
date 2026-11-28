"use client";

import { StepLayout } from "@/components/layout/StepLayout";
import { Button, Card, Chip, Notice } from "@/components/ui";
import { StepStatus } from "../components/StepStatus";
import { useStepData } from "@/hooks/useStepData";
import { useSubmitStep } from "@/hooks/useSubmitStep";
import type { PicksView, StepProps } from "@/types/onboarding";

/** 5a-8 조합 만들기: 담은 조합마다 탐색 로드맵을 만든다. */
export function PicksStep({ progress, onBack, onDone }: StepProps) {
  const { data, error } = useStepData<PicksView>("picks");
  const { submit, pending, error: submitError } = useSubmitStep("picks", onDone);
  if (!data) return <StepStatus error={error} />;
  const count = data.combos.length;

  return (
    <StepLayout
      progress={progress}
      onBack={onBack}
      title={`담은 조합 ${count}개로\n탐색 로드맵을 만들게요`}
      description="실제 트랙은 2학년에 올라갈 때 정해요. 로드맵에서 언제든 바꿀 수 있어요."
      footer={
        <>
          {submitError && <Notice tone="danger">{submitError}</Notice>}
          <Button disabled={pending} onClick={() => submit()}>
            탐색 로드맵 {count}개 만들기
          </Button>
        </>
      }
    >
      {data.combos.map((combo) => (
        <Card key={combo.label} tone="outline" title={combo.label} aside={combo.career}>
          <div className="grid grid-cols-2 gap-2">
            {[combo.track1, combo.track2].map((unit, i) => (
              <div key={unit.id} className="bg-surface flex flex-col gap-1 rounded-xl px-3 py-2.5">
                <span className="text-muted text-xs">{i + 1}트랙</span>
                <span className="text-sm font-bold">{unit.name}</span>
              </div>
            ))}
          </div>
          <ul className="flex flex-col gap-2">
            {combo.outline.map((year) => (
              <li key={year.year} className="flex items-start gap-2">
                <span className="w-10 flex-none pt-0.5 text-[13px] font-bold">{year.year}학년</span>
                <span className="flex flex-wrap gap-1.5">
                  {year.items.map((item) => (
                    <Chip
                      key={`${item.slot}-${item.name}`}
                      size="sm"
                      tone={item.slot === 1 ? "primary" : "neutral"}
                    >
                      {item.name}
                    </Chip>
                  ))}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      ))}
      <p className="text-hint text-center text-xs">
        파란색은 1트랙, 회색은 2트랙의 전공기초·전공필수 과목이에요.
      </p>
    </StepLayout>
  );
}
