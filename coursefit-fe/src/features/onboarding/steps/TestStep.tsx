"use client";

import { motion } from "motion/react";
import { useState } from "react";
import { StepLayout } from "@/components/layout/StepLayout";
import { Button, Card, Notice, OptionCard, Row } from "@/components/ui";
import { useHeaderOverride } from "@/hooks/useOnboardingHeader";
import { useStepData } from "@/hooks/useStepData";
import { errorMessage } from "@/lib/api";
import { useOnboardingHeaderStore } from "@/stores/onboardingHeaderStore";
import type { StepProps, TestView } from "@/types/onboarding";
import { cn } from "@/utils/cn";
import { countWord } from "@/utils/korean";
import { onboardingApi } from "../api";
import { StepStatus } from "../components/StepStatus";

type Phase = "intro" | "resume" | "question" | "choose";

/**
 * 간단한 적성 진단 (5a-2a 시작, 5a-2 문항, 5a-2d 이어서 하기, 5a-3b 동점).
 * 문항 화면은 틀 하나이고 문구만 바뀐다. 답을 누르면 바로 다음 문항으로 넘어가고,
 * 마지막 문항에서만 "결과 보기"를 눌러 끝낸다.
 * 데스크톱에서는 답과 유형을 큰 카드로 한 줄에 놓는다 (시안 8j와 같은 틀).
 */
export function TestStep({ onDone }: StepProps) {
  const { data, setData, error } = useStepData<TestView>("test");
  const [phase, setPhase] = useState<Phase | null>(null);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<string[]>([]);
  const [pending, setPending] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const total = data?.questions.length ?? 0;
  const answered = data?.result.answered ?? 0;
  const current: Phase =
    phase ?? (answered === 0 ? "intro" : answered < total ? "resume" : "choose");
  // 닫기: 테스트를 그만두고 앞 단계로 돌아간다. 답한 내용은 남아 있어 다시 오면 이어서 한다.
  const close = () => useOnboardingHeaderStore.getState().onBack?.();
  const asking = Boolean(data) && current === "question";
  useHeaderOverride(asking, `${index + 1} / ${total}`, close);
  if (!data) return <StepStatus error={error} />;

  const run = async (action: () => Promise<void>) => {
    setPending(true);
    setActionError(null);
    try {
      await action();
    } catch (e) {
      setActionError(errorMessage(e));
    }
    setPending(false);
  };

  const finish = async (view: TestView) => {
    setData(view);
    if (view.result.needs_choice) setPhase("choose");
    else onDone(await onboardingApi.state());
  };

  const last = index === total - 1;
  const answer = (no: number, value: number) =>
    run(async () => {
      setData(await onboardingApi.answer(no, value));
      if (!last) setIndex(index + 1);
    });

  const restart = () =>
    run(async () => {
      setData(await onboardingApi.resetTest());
      setIndex(0);
      setPhase("question");
    });

  const alert = actionError && <Notice tone="danger">{actionError}</Notice>;

  if (current === "intro") {
    return (
      <StepLayout
        title={"간단한 적성 진단으로\n시작할게요"}
        description="흥미 유형 6가지 중 나와 맞는 두 가지를 알려드려요."
        footer={<Button onClick={() => setPhase("question")}>시작하기</Button>}
      >
        <dl className="bg-surface divide-line flex flex-col divide-y rounded-[18px] px-5 py-1 lg:grid lg:grid-cols-3 lg:gap-4 lg:divide-y-0 lg:bg-transparent lg:p-0">
          {[
            ["문항 수", `${total}개`],
            ["걸리는 시간", "약 1분"],
            ["답하는 방법", "끌려요 · 보통 · 안 끌려요"],
          ].map(([label, value]) => (
            <div
              key={label}
              className="flex min-h-14 items-center justify-between gap-3 lg:flex-col lg:items-start lg:justify-center lg:gap-1.5 lg:rounded-[20px] lg:bg-white lg:px-[26px] lg:py-6"
            >
              <dt className="text-muted text-[15px]">{label}</dt>
              <dd className="text-[15.5px] font-bold lg:text-[21px] lg:font-extrabold lg:tracking-[-0.03em]">
                {value}
              </dd>
            </div>
          ))}
        </dl>
      </StepLayout>
    );
  }

  if (current === "resume") {
    return (
      <StepLayout
        title={`${answered + 1}번부터\n이어서 할까요?`}
        footer={
          <>
            {alert}
            {/* 데스크톱에서는 세 버튼을 오른쪽에 한 줄로 놓는다 */}
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-end">
              <Button variant="text" onClick={close} className="lg:mr-2">
                나중에 하기
              </Button>
              <Button
                variant="secondary"
                disabled={pending}
                onClick={restart}
                className="lg:w-[220px] lg:bg-white"
              >
                처음부터 다시 하기
              </Button>
              <Button
                className="lg:w-[220px]"
                onClick={() => {
                  setIndex(answered);
                  setPhase("question");
                }}
              >
                {answered + 1}번부터 이어서 하기
              </Button>
            </div>
          </>
        }
      >
        <div className="lg:hidden">
          <Card>
            <Row label="답한 문항" value={`${answered} / ${total}`} />
          </Card>
        </div>
        {/* 데스크톱: 한 줄을 길게 늘이지 않고, 문항마다 한 칸인 막대로 어디까지 답했는지 보여준다 */}
        <div className="hidden flex-col gap-4 rounded-[20px] bg-white px-[26px] py-6 lg:flex">
          <p className="flex items-baseline gap-2.5">
            <span className="text-muted text-[15px]">답한 문항</span>
            <span className="text-[21px] font-extrabold tracking-[-0.03em] tabular-nums">
              {answered} / {total}
            </span>
          </p>
          <div
            role="img"
            aria-label={`${total}문항 중 ${answered}문항 답함`}
            className="flex gap-1.5"
          >
            {Array.from({ length: total }, (_, i) => (
              <span
                key={i}
                className={cn(
                  "h-2.5 flex-1 rounded-full",
                  i < answered ? "bg-primary" : "bg-track",
                )}
              />
            ))}
          </div>
        </div>
      </StepLayout>
    );
  }

  if (current === "choose") {
    const { fixed, candidates, choose_count: count, needs_choice: needsChoice } = data.result;
    if (!needsChoice) {
      // 결과가 이미 정해진 상태로 다시 들어온 경우
      return (
        <StepLayout
          title={"흥미 유형을\n찾았어요"}
          description={data.result.top.map((t) => t.label).join(" · ")}
          footer={
            <>
              {alert}
              {/* 데스크톱에서는 한 줄로 놓고 "다음"을 오른쪽 끝에 둔다 */}
              <div className="flex flex-col gap-3 lg:flex-row-reverse lg:justify-start">
                <Button
                  className="lg:w-[220px]"
                  onClick={() => run(async () => onDone(await onboardingApi.state()))}
                >
                  다음
                </Button>
                <Button
                  variant="secondary"
                  disabled={pending}
                  onClick={restart}
                  className="lg:w-[220px] lg:bg-white"
                >
                  테스트 다시 하기
                </Button>
              </div>
            </>
          }
        >
          <div className="flex flex-col gap-3 lg:grid lg:grid-cols-2 lg:gap-4">
            {data.result.top.map((t) => (
              <Card key={t.code} title={`${t.label} ${t.code}`}>
                <p className="text-muted text-sm">{t.desc}</p>
              </Card>
            ))}
          </div>
        </StepLayout>
      );
    }
    const toggle = (code: string) =>
      setPicked(
        picked.includes(code) ? picked.filter((c) => c !== code) : [...picked, code].slice(-count),
      );
    return (
      <StepLayout
        title={`가까운 유형이\n${countWord(candidates.length)} 가지예요`}
        description={`점수가 같아요. 더 가까운 ${countWord(count)} 가지를 골라 주세요.${
          fixed.length > 0 ? ` ${fixed.map((t) => t.label).join(", ")}은 이미 정해졌어요.` : ""
        }`}
        footer={
          <>
            {alert}
            <p className="text-muted text-center text-[13px]">
              {count}개 중 {picked.length}개 골랐어요
            </p>
            <Button
              disabled={pending || picked.length !== count}
              onClick={() => run(async () => finish(await onboardingApi.chooseTypes(picked)))}
            >
              이 {countWord(count)} 가지로 결과 보기
            </Button>
          </>
        }
      >
        <div
          role="group"
          aria-label="점수가 같은 유형"
          className="flex flex-col gap-2.5 lg:grid lg:grid-cols-3 lg:gap-4"
        >
          {candidates.map((t) => (
            <OptionCard
              big
              key={t.code}
              role="checkbox"
              selected={picked.includes(t.code)}
              onSelect={() => toggle(t.code)}
              title={
                <>
                  {t.label} <span className="text-hint text-[13px] font-semibold">{t.score}점</span>
                </>
              }
              description={t.desc}
            />
          ))}
        </div>
      </StepLayout>
    );
  }

  const question = data.questions[index];
  const saved = data.answers[String(question.no)];
  return (
    <StepLayout
      title={"이런 활동은\n얼마나 끌리나요?"}
      description="정답은 없어요. 느낌대로 골라 주세요."
      footer={
        <>
          {alert}
          <p className="text-muted text-center text-[13px]">
            {last
              ? "마지막 문항이에요. 답을 바꾸려면 다시 눌러 주세요"
              : "답을 누르면 바로 다음 문항으로 넘어가요"}
          </p>
          {(index > 0 || last) && (
            <div className="flex gap-2">
              {index > 0 && (
                <Button
                  variant="secondary"
                  block={false}
                  className="w-24 lg:bg-white"
                  onClick={() => setIndex(index - 1)}
                >
                  이전
                </Button>
              )}
              {last && (
                <Button
                  className="flex-1"
                  disabled={pending || saved === undefined}
                  onClick={() => run(async () => finish(data))}
                >
                  결과 보기
                </Button>
              )}
            </div>
          )}
        </>
      }
    >
      <motion.div
        key={question.no}
        className="flex flex-col gap-2"
        initial={{ opacity: 0, x: 20 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.2, ease: "easeOut" }}
      >
        <div className="bg-surface mb-2 flex flex-col gap-1.5 rounded-[18px] p-5 lg:mb-3 lg:rounded-[20px] lg:bg-white lg:px-[26px] lg:py-6">
          <span className="text-primary text-[12.5px] font-bold">활동 {question.no}</span>
          <p className="text-[19px] leading-[1.45] font-bold">{question.text}</p>
        </div>
        <div
          role="radiogroup"
          aria-label="얼마나 끌리는지"
          className="flex flex-col gap-2 lg:grid lg:grid-cols-3 lg:gap-4"
        >
          {data.choices.map((c) => (
            <OptionCard
              big
              key={c.value}
              selected={saved === c.value}
              disabled={pending}
              onSelect={() => answer(question.no, c.value)}
              title={c.label}
            />
          ))}
        </div>
      </motion.div>
    </StepLayout>
  );
}
