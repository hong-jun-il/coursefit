"use client";

import { useState } from "react";
import { StepLayout } from "@/components/layout/StepLayout";
import { Button, Card, Chip, Notice } from "@/components/ui";
import { useStepData } from "@/hooks/useStepData";
import { useSubmitStep } from "@/hooks/useSubmitStep";
import type { DraftView, StepProps } from "@/types/onboarding";
import { credits } from "@/utils/format";
import { shortUnitName } from "@/utils/korean";
import { StepStatus } from "../components/StepStatus";

/**
 * 로드맵 초안. 부족한 요건을 남은 학기에 채운 결과를 보여준다.
 * - 3a-4: 남은 학기가 짧은 학생에게 학기별로 보여준다.
 * - 5b-4: 2~4학년이 남은 학생에게 학년별로 줄여 보여준다.
 */
export function DraftStep({ onDone }: StepProps) {
  const { data, error } = useStepData<DraftView>("draft");
  const { submit, pending, error: submitError } = useSubmitStep("draft", onDone);
  const [adjustClicked, setAdjustClicked] = useState(false);
  if (!data) return <StepStatus error={error} />;
  const { plan, basis, yearly } = data;
  const { graduation } = plan;
  const tracks = [plan.program.track1, plan.program.track2]
    .filter((t) => t !== null)
    .map(shortUnitName)
    .join(" × ");

  const footer = (
    <>
      {submitError && <Notice tone="danger">{submitError}</Notice>}
      {adjustClicked && (
        <p role="status" className="text-muted text-center text-[13px]">
          조정 화면은 준비 중이에요.
        </p>
      )}
      <div className="flex gap-2">
        <Button
          variant="secondary"
          block={false}
          className="w-[120px] flex-none"
          onClick={() => setAdjustClicked(true)}
        >
          조정할래요
        </Button>
        <Button className="flex-1" disabled={pending} onClick={() => submit()}>
          이대로 시작하기
        </Button>
      </div>
    </>
  );

  if (yearly) {
    return (
      <StepLayout
        title={`${tracks}로\n${yearly[0].year}~${yearly[yearly.length - 1].year}학년을 채워봤어요`}
        description="트랙마다 39학점씩, 교과 130학점과 비교과 800포인트를 기준으로 했어요."
        footer={footer}
      >
        {yearly.map((y) => (
          <section
            key={y.year}
            className="bg-surface flex flex-col gap-2 rounded-[18px] px-4 py-3.5"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold">{y.year}학년</h2>
              <Chip size="sm" tone={y.tag === "졸업 요건" ? "success" : "primary"}>
                {y.tag}
              </Chip>
            </div>
            <ul className="flex flex-wrap gap-1.5">
              {y.courses.map((name) => (
                <li
                  key={name}
                  className="rounded-[9px] bg-white px-[9px] py-[5px] text-[13px] font-semibold"
                >
                  {name}
                </li>
              ))}
              {y.more > 0 && (
                <li className="text-muted px-1 py-[5px] text-[13px]">외 {y.more}과목</li>
              )}
            </ul>
            {y.note && <p className="text-hint text-[12.5px]">{y.note}</p>}
          </section>
        ))}
        {plan.warnings.map((w) => (
          <Notice key={w} tone="warn">
            {w}
          </Notice>
        ))}
      </StepLayout>
    );
  }

  return (
    <StepLayout
      title={"졸업요건에 맞춰\n남은 학기를 채워봤어요"}
      description={
        basis.length > 0
          ? `${basis.join(", ")} ${basis.every((b) => b.endsWith("형")) ? "흥미" : "진로"} 기준이에요. 언제든 바꿀 수 있어요.`
          : `${tracks} 기준이에요. 언제든 바꿀 수 있어요.`
      }
      footer={footer}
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
