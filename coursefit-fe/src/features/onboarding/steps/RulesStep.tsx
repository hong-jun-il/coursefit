"use client";

import { useState } from "react";
import { StepLayout } from "@/components/layout/StepLayout";
import { Button, Chip, Notice, OptionCard } from "@/components/ui";
import { StepStatus } from "../components/StepStatus";
import { useStepData } from "@/hooks/useStepData";
import { useSubmitStep } from "@/hooks/useSubmitStep";
import type { RulesView, StepProps } from "@/types/onboarding";

function RuleRow({ badge, title, sub }: { badge: string; title: string; sub: string }) {
  return (
    <div className="border-line flex items-center gap-3 rounded-2xl border px-4 py-3.5">
      <Chip size="sm">{badge}</Chip>
      <span className="flex flex-col gap-0.5">
        <span className="text-[15px] font-bold">{title}</span>
        <span className="text-hint text-[13px]">{sub}</span>
      </span>
    </div>
  );
}

/** 5a-1, 5c-1, 5d-1 규칙 안내: 소속에 따라 트랙을 고르는 규칙이 다르다. */
export function RulesStep({ onDone }: StepProps) {
  const { data, error } = useStepData<RulesView>("rules");
  const { submit, pending, error: submitError } = useSubmitStep("rules", onDone);
  const [choice, setChoice] = useState<string | null>(null);
  if (!data) return <StepStatus error={error} />;

  const { kind, name } = data.admission_unit;
  const isDept = kind === "department" || kind === "major";
  const picked =
    choice ??
    (isDept
      ? data.single === null
        ? "more"
        : data.single
          ? "single"
          : "more"
      : (data.way ?? "test"));
  const footer = (label: string, onClick: () => void) => (
    <>
      {submitError && <Notice tone="danger">{submitError}</Notice>}
      <Button disabled={pending} onClick={onClick}>
        {label}
      </Button>
    </>
  );

  if (isDept) {
    return (
      <StepLayout
        title={`${[data.own_unit?.division, name].filter(Boolean).join(" ")}\n입학을 축하해요 :)`}
        description="제1전공은 소속 전공이에요. 제2전공은 다른 트랙·학과에서 자유롭게 고르거나, 하나만 할 수도 있어요."
        footer={footer(picked === "single" ? "로드맵 초안 만들기" : "제2전공 고르러 가기", () =>
          submit({ single: picked === "single" }),
        )}
      >
        <h2 className="text-[15px] font-bold">전공은 이렇게 이수해요</h2>
        <RuleRow badge="제1전공" title={name} sub="소속 전공이 그대로 제1전공이에요" />
        <RuleRow
          badge="제2전공"
          title="다른 트랙·학과에서 자유롭게"
          sub="고르지 않고 하나만 해도 돼요"
        />
        <h2 className="mt-3 text-[15px] font-bold">제2전공은 어떻게 할까요?</h2>
        <div role="radiogroup" aria-label="제2전공 선택" className="flex flex-col gap-2.5">
          <OptionCard
            selected={picked === "more"}
            onSelect={() => setChoice("more")}
            title="하나 더 고르기"
            description="어떤 방향으로 고를지부터 정해요"
          />
          <OptionCard
            selected={picked === "single"}
            onSelect={() => setChoice("single")}
            title="하나만 하기"
            description="제1전공만으로 바로 로드맵 초안을 만들어요"
          />
        </div>
      </StepLayout>
    );
  }

  const undeclared = kind === "undeclared";
  return (
    <StepLayout
      title={`${name} 입학을\n축하해요 :)`}
      description={
        undeclared
          ? "1트랙은 학교 전체 학부에서 골라요. 고른 1트랙의 학부가 내 소속이 돼요."
          : "트랙은 2학년에 올라갈 때 2개를 골라요."
      }
      footer={footer(picked === "test" ? "테스트 시작하기" : "트랙 둘러보기", () =>
        submit({ way: picked === "test" ? "test" : "browse" }),
      )}
    >
      <h2 className="text-[15px] font-bold">트랙은 이렇게 골라요</h2>
      {undeclared ? (
        <RuleRow
          badge="1트랙"
          title="학교 전체 학부에서 1개"
          sub="고른 트랙의 학부가 내 소속이 돼요"
        />
      ) : (
        <RuleRow
          badge="1트랙"
          title={`${name} ${data.first_track_count}개 트랙 중 1개`}
          sub="소속 학부 안에서 꼭 하나를 골라요"
        />
      )}
      <RuleRow
        badge="2트랙"
        title="학교 전체 트랙 중 자유롭게"
        sub="다른 단과대 트랙도 고를 수 있어요"
      />
      <h2 className="mt-3 text-[15px] font-bold">어떻게 찾아볼까요?</h2>
      <div role="radiogroup" aria-label="트랙을 찾는 방법" className="flex flex-col gap-2.5">
        <OptionCard
          selected={picked === "test"}
          onSelect={() => setChoice("test")}
          title={
            <>
              1분 테스트로 추천받기 <Chip size="sm">추천</Chip>
            </>
          }
          description="12문항으로 흥미 유형을 찾고 맞는 트랙을 보여드려요"
        />
        <OptionCard
          selected={picked === "browse"}
          onSelect={() => setChoice("browse")}
          title={
            undeclared ? "학부별로 직접 둘러보기" : `${data.first_track_count}개 트랙 직접 둘러보기`
          }
          description={
            undeclared
              ? "학부마다 어떤 트랙이 있는지 살펴봐요"
              : "트랙마다 배우는 것과 졸업 후 진로를 살펴봐요"
          }
        />
      </div>
    </StepLayout>
  );
}
