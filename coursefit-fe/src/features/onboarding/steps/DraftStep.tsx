"use client";

import { StepLayout } from "@/components/layout/StepLayout";
import { Button, Card, Chip, Notice } from "@/components/ui";
import { MajorBadge } from "@/features/roadmap/components/MajorBadge";
import { useStepData } from "@/hooks/useStepData";
import { useSubmitStep } from "@/hooks/useSubmitStep";
import type { DraftView, StepProps } from "@/types/onboarding";
import { credits } from "@/utils/format";
import { shortUnitName } from "@/utils/korean";
import { DraftLoading } from "../components/DraftLoading";
import { cn } from "@/utils/cn";
import { StepStatus } from "../components/StepStatus";

/**
 * 로드맵 초안. 부족한 요건을 남은 학기에 채운 결과를 보여준다.
 * - 3a-4: 남은 학기가 짧은 학생에게 학기별로 보여준다.
 * - 5b-4: 2~4학년이 남은 학생에게 학년별로 줄여 보여준다.
 * 데스크톱에서는 두 트랙을 흰 카드 하나에 세로선으로 나눠 놓고, 학년 요약은 내 로드맵처럼 학년별 흰 카드에 과목을 한 줄씩 적는다 (시안 8b).
 */
export function DraftStep({ onDone }: StepProps) {
  const { data, error } = useStepData<DraftView>("draft");
  const { submit, pending, error: submitError } = useSubmitStep("draft", onDone);
  if (!data) return error ? <StepStatus error={error} /> : <DraftLoading />;
  const { plan, yearly } = data;
  const { graduation } = plan;
  const tracks = [plan.program.track1, plan.program.track2]
    .filter((t) => t !== null)
    .map(shortUnitName)
    .join(" × ");

  const footer = (
    <>
      {submitError && <Notice tone="danger">{submitError}</Notice>}
      <Button disabled={pending} onClick={() => submit()}>
        이대로 시작하기
      </Button>
    </>
  );

  if (yearly) {
    return (
      <StepLayout
        title={`${yearly[0].year}~${yearly[yearly.length - 1].year}학년을 채워봤어요`}
        footer={footer}
      >
        {/* 카드들은 제목보다 양쪽으로 8px씩 넓다 (시안 1c-4의 여백 16px) */}
        <div className="-mx-2 flex flex-col gap-2 lg:mx-0 lg:gap-4">
          <ul className="flex flex-col gap-1.5 pb-1.5 lg:grid lg:auto-cols-fr lg:grid-flow-col lg:gap-0 lg:rounded-[20px] lg:bg-white lg:py-6">
            {data.check.tracks.map((t) => {
              const basic = t.basic.required ?? 0;
              const required = t.required.required ?? 0;
              const elective = (t.subtotal.required ?? 0) - basic - required;
              return (
                <li
                  key={t.slot}
                  className="border-line flex flex-col gap-1 rounded-[14px] border px-3.5 py-3 lg:gap-4 lg:rounded-none lg:border-0 lg:border-l lg:px-7 lg:py-0 lg:first:border-l-0"
                >
                  <span className="flex min-w-0 items-center gap-1.5 lg:flex-col lg:items-start lg:gap-1">
                    <span className="bg-primary-soft text-primary-strong flex-none rounded-md px-1.5 py-0.5 text-[11.5px] font-bold lg:bg-transparent lg:p-0 lg:text-sm">
                      {t.slot}트랙
                    </span>
                    <span className="text-[15px] font-bold break-keep lg:text-[19px] lg:font-extrabold lg:tracking-[-0.03em]">
                      {t.name}
                    </span>
                  </span>
                  <span className="text-muted text-[12.5px] leading-normal lg:hidden">
                    전공기초 {credits(basic)} · 전공필수 {credits(required)} · 전공선택{" "}
                    {credits(elective)}
                  </span>
                  <dl className="hidden gap-7 lg:flex">
                    {(
                      [
                        ["전공기초", basic],
                        ["전공필수", required],
                        ["전공선택", elective],
                      ] as const
                    ).map(([label, value]) => (
                      <div key={label} className="flex flex-col gap-1">
                        <dt className="text-muted text-[13.5px] font-semibold">{label}</dt>
                        <dd className="text-muted text-sm font-semibold tabular-nums">
                          <strong className="text-ink mr-0.5 text-[22px] font-bold tracking-[-0.03em]">
                            {credits(value)}
                          </strong>
                          학점
                        </dd>
                      </div>
                    ))}
                  </dl>
                </li>
              );
            })}
          </ul>
          <div className="flex flex-col gap-2 lg:grid lg:auto-cols-fr lg:grid-flow-col lg:gap-4">
            {yearly.map((y) => (
              <section
                key={y.year}
                className="bg-surface flex flex-col gap-2 rounded-[18px] px-4 py-3.5 lg:gap-3 lg:rounded-[20px] lg:bg-white lg:px-3 lg:pt-4 lg:pb-4"
              >
                <div className="flex items-center justify-between lg:px-1.5">
                  <h2 className="text-primary-strong text-base font-bold lg:text-lg lg:font-extrabold lg:tracking-[-0.03em]">
                    {y.year}학년
                  </h2>
                  <span
                    className={cn(
                      "rounded-md px-[7px] py-[3px] text-[12.5px] font-bold",
                      y.tag === "졸업 요건"
                        ? "bg-success-soft text-success-deep"
                        : "bg-primary-soft text-primary-strong",
                    )}
                  >
                    {y.tag}
                  </span>
                </div>
                {y.terms.map((term) => (
                  <div key={term.term} className="flex items-start gap-2 lg:flex-col lg:gap-[5px]">
                    <span className="text-muted lg:text-ink w-[34px] flex-none pt-1.5 text-xs font-bold lg:w-auto lg:px-1.5 lg:pt-0 lg:text-sm">
                      {term.term}학기
                    </span>
                    <ul className="flex min-w-0 flex-1 flex-wrap gap-1.5 lg:w-full lg:flex-col lg:flex-nowrap lg:gap-[5px]">
                      {term.courses.map((name, i) => (
                        <li
                          key={name}
                          className="lg:bg-surface flex items-center gap-1.5 rounded-[9px] bg-white px-[9px] py-[5px] text-[13px] font-semibold lg:min-h-[34px] lg:py-1.5 lg:pr-[9px] lg:pl-2.5 lg:leading-[1.3]"
                        >
                          <span className="min-w-0 lg:flex-1">{name}</span>
                          <MajorBadge major={term.majors?.[i]} />
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
                {y.note && (
                  <p className="text-hint text-[12.5px] leading-normal lg:mt-auto lg:px-1.5">
                    {y.note}
                  </p>
                )}
              </section>
            ))}
          </div>
        </div>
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
      description={`${tracks} 기준이에요. 언제든 바꿀 수 있어요.`}
      footer={footer}
    >
      {/* 편성표에 과목이 모자라 요건이 차지 않으면 졸업할 수 있다고 하지 않는다. 까닭은 아래 warnings에 나온다 */}
      {(graduation.delayed || graduation.met !== false) && (
        <Notice tone={graduation.delayed ? "warn" : "success"}>
          <b>
            {graduation.unplaced_credits > 0
              ? `남은 ${credits(graduation.unplaced_credits)}학점은 시작 후 로드맵에서 학기를 추가해 담아 주세요.`
              : graduation.delayed
                ? `남은 요건을 채우려면 초과학기가 필요해요. ${graduation.year}년 ${graduation.month}월 졸업 예상이에요`
                : `이대로면 ${graduation.year}년 ${graduation.month}월에 졸업할 수 있어요`}
          </b>
        </Notice>
      )}
      <div className="flex flex-col gap-3 lg:grid lg:grid-cols-2 lg:items-start lg:gap-4">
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
                  className="lg:bg-surface flex items-center gap-2 rounded-xl bg-white px-3 py-2.5"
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
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>
      {plan.warnings.map((w) => (
        <Notice key={w} tone="warn">
          {w}
        </Notice>
      ))}
      <p className="text-hint text-center text-xs leading-normal lg:text-left">
        개설 학기는 수강신청 때 다시 확인해 주세요.
      </p>
    </StepLayout>
  );
}
