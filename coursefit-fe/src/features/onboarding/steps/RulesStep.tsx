"use client";

import { useState } from "react";
import { StepLayout } from "@/components/layout/StepLayout";
import { Button, Notice, OptionCard } from "@/components/ui";
import { useStepData } from "@/hooks/useStepData";
import { useSubmitStep } from "@/hooks/useSubmitStep";
import type { RulesView, StepProps } from "@/types/onboarding";
import { cn } from "@/utils/cn";
import { StepStatus } from "../components/StepStatus";

/** 작은 네모 꼬리표. solid는 파란 바탕에 흰 글자다 (시안 1b-1의 "1트랙", "추천"). */
function Tag({ solid = false, children }: { solid?: boolean; children: string }) {
  return (
    <span
      className={cn(
        "flex-none rounded-md px-2 py-[3px] text-[12.5px] font-bold",
        solid ? "bg-primary text-white" : "bg-primary-soft text-primary-strong",
      )}
    >
      {children}
    </span>
  );
}

function RuleRow({
  badge,
  title,
  sub,
  first = false,
}: {
  badge: string;
  title: string;
  sub?: string;
  /** 첫 줄(1트랙, 제1전공)의 꼬리표는 진하게 */
  first?: boolean;
}) {
  return (
    <div className="border-line flex items-center gap-3.5 rounded-[18px] border-[1.5px] px-[18px] py-4 lg:bg-white">
      <Tag solid={first}>{badge}</Tag>
      <span className="flex flex-col gap-0.5">
        <span className="text-[16.5px] leading-snug font-bold">{title}</span>
        {sub && <span className="text-muted text-[13.5px]">{sub}</span>}
      </span>
    </div>
  );
}

/** 5a-1, 5c-1, 5d-1 규칙 안내: 소속에 따라 트랙을 고르는 규칙이 다르다. 데스크톱에서는 규칙과 고르는 카드를 두 칸으로 놓는다. */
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
      : data.way === "browse"
        ? "browse"
        : "career");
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
        <div className="flex flex-col gap-3 lg:grid lg:grid-cols-2 lg:gap-4">
          <RuleRow first badge="제1전공" title={name} sub="소속 전공이 그대로 제1전공이에요" />
          <RuleRow
            badge="제2전공"
            title="다른 트랙·학과에서 자유롭게"
            sub="고르지 않고 하나만 해도 돼요"
          />
        </div>
        <h2 className="mt-3 text-base font-bold">제2전공은 어떻게 할까요?</h2>
        <div
          role="radiogroup"
          aria-label="제2전공 선택"
          className="flex flex-col gap-2.5 lg:grid lg:grid-cols-2 lg:gap-4"
        >
          <OptionCard
            big
            selected={picked === "more"}
            onSelect={() => setChoice("more")}
            title="하나 더 고르기"
            description="어떤 방향으로 고를지부터 정해요"
          />
          <OptionCard
            big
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
      footer={footer(picked === "career" ? "다음" : "트랙 둘러보기", () =>
        submit({ way: picked === "career" ? "career" : "browse" }),
      )}
    >
      <h2 className="text-[15px] font-bold">트랙은 이렇게 골라요</h2>
      <div className="flex flex-col gap-3 lg:grid lg:grid-cols-2 lg:gap-4">
        {undeclared ? (
          <RuleRow first badge="1트랙" title="학교 전체 학부에서 1개" />
        ) : (
          <RuleRow first badge="1트랙" title={`${name} ${data.first_track_count}개 트랙 중 1개`} />
        )}
        <RuleRow
          badge="2트랙"
          title="학교 전체 트랙 중 자유롭게"
          sub="다른 단과대 트랙도 고를 수 있어요"
        />
      </div>
      <h2 className="mt-3 text-base font-bold">어떻게 찾아볼까요?</h2>
      <div
        role="radiogroup"
        aria-label="트랙을 찾는 방법"
        className="flex flex-col gap-2.5 lg:grid lg:grid-cols-2 lg:gap-4"
      >
        <OptionCard
          big
          selected={picked === "career"}
          onSelect={() => setChoice("career")}
          title={
            <>
              <span className="flex items-center gap-1.5">
                하고 싶은 일로 찾기
                <span className="bg-primary rounded-md px-1.5 py-0.5 text-[11.5px] font-bold text-white">
                  추천
                </span>
              </span>
            </>
          }
          description="그 일로 이어지는 트랙을 보여드려요"
        />
        <OptionCard
          big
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
