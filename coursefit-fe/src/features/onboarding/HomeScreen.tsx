"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { StepLayout } from "@/components/layout/StepLayout";
import { Button, Card, Notice, Row, Spinner } from "@/components/ui";
import { errorMessage } from "@/lib/api";
import { useStudentId } from "@/hooks/useStudentId";
import { clearStudentId } from "@/lib/session";
import { onboardingApi } from "./api";
import { queryKeys } from "@/lib/queryKeys";

/** 온보딩을 마친 뒤 도착하는 자리. 홈 화면은 아직 만들지 않았다. */
export function HomeScreen() {
  const router = useRouter();
  const client = useQueryClient();
  const studentId = useStudentId();
  const { data: me, error } = useQuery({
    queryKey: queryKeys.me,
    queryFn: onboardingApi.me,
    enabled: Boolean(studentId),
  });

  useEffect(() => {
    if (studentId === null) router.replace("/onboarding");
    else if (me && !me.state.completed) router.replace("/onboarding/flow");
  }, [studentId, me, router]);

  if (error) {
    return (
      <div className="px-6 pt-16">
        <Notice tone="danger">{errorMessage(error)}</Notice>
      </div>
    );
  }
  if (!me || !me.state.completed) return <Spinner />;
  const { program } = me.student;

  const restart = async () => {
    await onboardingApi.reset();
    clearStudentId();
    client.clear();
    router.push("/onboarding");
  };

  return (
    <StepLayout
      title={`${me.student.name}님,\n준비가 끝났어요`}
      description="홈 화면은 다음 단계에서 만들어요. 지금은 온보딩 결과만 보여줘요."
      footer={
        <Button variant="secondary" onClick={restart}>
          온보딩 처음부터 다시 하기 (시연용)
        </Button>
      }
    >
      <Card>
        <Row label="소속" value={me.student.admission_unit.name} />
        <Row label="1트랙" value={program.track1?.name ?? "없음"} />
        <Row label="2트랙" value={program.track2?.name ?? "없음"} />
        <Row label="이수 유형" value={program.label} />
        <Row label="만든 로드맵" value={`${me.roadmaps.length}개`} />
      </Card>
    </StepLayout>
  );
}
