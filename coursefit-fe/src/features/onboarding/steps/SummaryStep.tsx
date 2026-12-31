"use client";

import { StepLayout } from "@/components/layout/StepLayout";
import { Button, Card, Notice, Row } from "@/components/ui";
import { useIsDesktop } from "@/hooks/useIsDesktop";
import { useStepData } from "@/hooks/useStepData";
import { useSubmitStep } from "@/hooks/useSubmitStep";
import type { StepProps, SummaryView } from "@/types/onboarding";
import { credits } from "@/utils/format";
import { shortUnitName } from "@/utils/korean";
import { GraduationBoard } from "../components/GraduationBoard";
import { GraduationCard } from "../components/GraduationCard";
import { ResultLayout } from "../components/ResultLayout";
import { StepStatus } from "../components/StepStatus";

/** 3a-2 불러오기 완료: 학적과 졸업요건 판정 결과를 확인한다. 데스크톱에서는 길 그림 아래에 졸업요건을 크게 둔다. */
export function SummaryStep({ onDone }: StepProps) {
  const { data, error } = useStepData<SummaryView>("summary");
  const { submit, pending, error: submitError } = useSubmitStep("summary", onDone);
  const desktop = useIsDesktop();
  if (!data) return <StepStatus error={error} />;
  const { counts, student, check } = data;
  const { program } = student;
  const tracks = [program.track1, program.track2]
    .filter((t) => t !== null)
    .map((t) => shortUnitName(t.name))
    .join(" × ");

  const title = (
    <>
      <span className="text-primary">
        {counts.courses}과목 · {credits(counts.credits)}학점
      </span>
      을{"\n"}불러왔어요
    </>
  );
  const footer = (
    <>
      {submitError && <Notice tone="danger">{submitError}</Notice>}
      <Button disabled={pending} onClick={() => submit()}>
        계속하기
      </Button>
    </>
  );

  if (desktop) {
    const names = [program.track1, program.track2].filter((t) => t !== null).map((t) => t.name);
    return (
      <ResultLayout
        title={title}
        student={student}
        chips={[
          ...names.map((name, i) => (names.length > 1 ? `${i + 1}트랙 ${name}` : name)),
          `${program.label} (${program.short})`,
        ]}
        footer={footer}
      >
        <GraduationBoard check={check} />
      </ResultLayout>
    );
  }

  return (
    <StepLayout
      title={title}
      description={
        counts.in_progress_courses > 0
          ? `이번 학기 신청한 ${counts.in_progress_courses}과목도 함께 반영했어요.`
          : undefined
      }
      footer={footer}
    >
      <div className="flex flex-col gap-3">
        <Card>
          <Row label="이름" value={student.name} />
          <Row label="학과" value={student.admission_unit.name} />
          <Row label="학년" value={`${student.year}학년 ${student.term}학기`} />
          <Row label="트랙" value={tracks || "아직 없어요"} />
          <Row label="이수 유형" value={`${program.label} (${program.short})`} />
        </Card>
        <GraduationCard check={check} />
      </div>
    </StepLayout>
  );
}
