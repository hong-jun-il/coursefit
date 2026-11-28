"use client";

import { motion } from "motion/react";
import { useState } from "react";
import { StepLayout } from "@/components/layout/StepLayout";
import { Button, Card, Notice, OptionCard, Row } from "@/components/ui";
import { errorMessage } from "@/lib/api";
import { onboardingApi } from "../api";
import { StepStatus } from "../components/StepStatus";
import { useStepData } from "@/hooks/useStepData";
import type { StepProps, TestView } from "@/types/onboarding";

type Phase = "intro" | "resume" | "question" | "choose";

/**
 * 간이 흥미 탐색 (5a-2a 시작, 5a-2 문항, 5a-2d 이어서 하기, 5a-3b 동점).
 * 문항 화면은 틀 하나이고 문구만 바뀐다. 답을 누르면 바로 다음 문항으로 넘어간다.
 */
export function TestStep({ onBack, onDone }: StepProps) {
  const { data, setData, error } = useStepData<TestView>("test");
  const [phase, setPhase] = useState<Phase | null>(null);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<string[]>([]);
  const [pending, setPending] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  if (!data) return <StepStatus error={error} />;

  const total = data.questions.length;
  const answered = data.result.answered;
  const current: Phase =
    phase ?? (answered === 0 ? "intro" : answered < total ? "resume" : "choose");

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

  const answer = (no: number, value: number) =>
    run(async () => {
      const view = await onboardingApi.answer(no, value);
      if (index + 1 < total) {
        setData(view);
        setIndex(index + 1);
      } else await finish(view);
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
        onBack={onBack}
        title={"흥미 유형부터\n찾아볼게요"}
        description="여섯 가지 흥미 유형 중 나와 가까운 두 가지를 알려드려요."
        footer={<Button onClick={() => setPhase("question")}>시작하기</Button>}
      >
        <Card>
          <Row label="문항 수" value={`${total}개`} />
          <Row label="걸리는 시간" value="약 1분" />
          <Row label="답하는 방법" value={data.choices.map((c) => c.label).join(" · ")} />
        </Card>
        <Notice>중간에 나가도 이어서 할 수 있어요. 간이 흥미 탐색이라 표준 검사와는 달라요.</Notice>
      </StepLayout>
    );
  }

  if (current === "resume") {
    return (
      <StepLayout
        onBack={onBack}
        title={`${answered + 1}번부터\n이어서 할까요?`}
        description={`지난번에 ${answered}번까지 답했어요. 답한 내용은 그대로 남아 있어요.`}
        footer={
          <>
            {alert}
            <Button
              onClick={() => {
                setIndex(answered);
                setPhase("question");
              }}
            >
              {answered + 1}번부터 이어서 하기
            </Button>
            <Button variant="secondary" disabled={pending} onClick={restart}>
              처음부터 다시 하기
            </Button>
          </>
        }
      >
        <Card>
          <Row label="답한 문항" value={`${answered} / ${total}`} />
        </Card>
      </StepLayout>
    );
  }

  if (current === "choose") {
    const { fixed, candidates, choose_count: count, needs_choice: needsChoice } = data.result;
    if (!needsChoice) {
      // 이미 결과가 정해진 상태로 다시 들어온 경우
      return (
        <StepLayout
          onBack={onBack}
          title={"흥미 유형을\n찾았어요"}
          description={data.result.top.map((t) => t.label).join(" · ")}
          footer={
            <>
              {alert}
              <Button onClick={() => run(async () => onDone(await onboardingApi.state()))}>
                다음
              </Button>
              <Button variant="secondary" disabled={pending} onClick={restart}>
                테스트 다시 하기
              </Button>
            </>
          }
        >
          {data.result.top.map((t) => (
            <Card key={t.code} title={`${t.label} ${t.code}`}>
              <p className="text-muted text-sm">{t.desc}</p>
            </Card>
          ))}
        </StepLayout>
      );
    }
    const toggle = (code: string) =>
      setPicked(
        picked.includes(code) ? picked.filter((c) => c !== code) : [...picked, code].slice(-count),
      );
    return (
      <StepLayout
        onBack={onBack}
        title={`점수가 같은 유형이 있어요\n더 가까운 ${count}가지를 골라주세요`}
        description={
          fixed.length > 0
            ? `${fixed.map((t) => t.label).join(", ")}은 이미 정해졌어요.`
            : undefined
        }
        footer={
          <>
            {alert}
            <Button
              disabled={pending || picked.length !== count}
              onClick={() => run(async () => finish(await onboardingApi.chooseTypes(picked)))}
            >
              이 유형으로 결과 보기
            </Button>
          </>
        }
      >
        <div role="group" aria-label="동점인 유형" className="flex flex-col gap-2.5">
          {candidates.map((t) => (
            <OptionCard
              key={t.code}
              role="checkbox"
              selected={picked.includes(t.code)}
              onSelect={() => toggle(t.code)}
              title={`${t.label} ${t.code}`}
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
      progress={(index + 1) / total}
      progressText={`${index + 1} / ${total}`}
      onBack={onBack}
      title={"이런 활동은\n얼마나 끌리나요?"}
      description="정답은 없어요. 느낌대로 골라주세요."
      footer={
        <>
          {alert}
          <p className="text-muted text-center text-[13px]">
            답을 누르면 바로 다음 문항으로 넘어가요
          </p>
          {index > 0 && (
            <Button
              variant="secondary"
              block={false}
              className="w-24"
              onClick={() => setIndex(index - 1)}
            >
              이전
            </Button>
          )}
        </>
      }
    >
      <motion.div
        key={question.no}
        className="flex flex-col gap-3"
        initial={{ opacity: 0, x: 20 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.2, ease: "easeOut" }}
      >
        <div className="bg-surface mb-2 flex flex-col gap-1.5 rounded-[18px] p-5">
          <span className="text-primary text-[12.5px] font-bold">활동 {question.no}</span>
          <p className="text-[19px] leading-[1.45] font-bold">{question.text}</p>
        </div>
        <div role="radiogroup" aria-label="얼마나 끌리는지" className="flex flex-col gap-2">
          {data.choices.map((c) => (
            <OptionCard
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
