"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { StepLayout } from "@/components/layout/StepLayout";
import { Button, Card, Notice, OptionCard, Row, TextField } from "@/components/ui";
import { errorMessage } from "@/lib/api";
import { setStudentId } from "@/lib/session";
import { onboardingApi } from "./api";
import { queryKeys } from "@/lib/queryKeys";

/** 3a-0 수집·이용 동의와 3a-1 로그인. 지금은 목데이터라 비밀번호를 받지 않는다. */
export function LoginScreen() {
  const router = useRouter();
  const [agreed, setAgreed] = useState(false);
  const [phase, setPhase] = useState<"consent" | "login">("consent");
  const [studentNo, setStudentNo] = useState("");
  const [inputError, setInputError] = useState<string | null>(null);
  const mock = useQuery({ queryKey: queryKeys.mockStudents, queryFn: onboardingApi.mockStudents });
  const loginMutation = useMutation({
    mutationFn: (no: string) => onboardingApi.login(no, agreed),
    onSuccess: ({ state }, no) => {
      setStudentId(no);
      router.push(state.completed ? "/home" : "/onboarding/flow");
    },
  });
  const pending = loginMutation.isPending || loginMutation.isSuccess;
  const error =
    inputError ??
    (loginMutation.error ? errorMessage(loginMutation.error) : null) ??
    (mock.error ? "서버에 연결하지 못했어요. 백엔드가 켜져 있는지 확인해 주세요." : null);

  const login = (event?: FormEvent) => {
    event?.preventDefault();
    const no = studentNo.trim();
    if (!no) return setInputError("학번을 입력해 주세요.");
    setInputError(null);
    loginMutation.mutate(no);
  };

  if (phase === "consent") {
    return (
      <StepLayout
        title={"이수내역을 불러오려면\n동의가 필요해요"}
        description="아래 정보를 가져와서 졸업요건 계산과 로드맵 추천에만 써요."
        footer={
          <Button disabled={!agreed} onClick={() => setPhase("login")}>
            동의하고 계속하기
          </Button>
        }
      >
        <Card>
          <Row label="가져오는 정보" value="학적 · 수강 · 성적 · 트랙" />
          <Row label="쓰는 곳" value="졸업요건 계산, 로드맵 추천" />
          <Row label="보관 기간" value="탈퇴하면 바로 삭제" />
          <Row label="비밀번호" value="받지 않아요" />
        </Card>
        <OptionCard
          role="checkbox"
          selected={agreed}
          onSelect={() => setAgreed(!agreed)}
          title="(필수) 성적·이수내역 수집·이용 동의"
        />
      </StepLayout>
    );
  }

  return (
    <StepLayout
      onBack={() => setPhase("consent")}
      title={"안녕하세요 :)\n학번으로 시작해요"}
      description="지금까지 들은 과목과 학점을 불러와서 졸업요건에 맞는 로드맵을 먼저 만들어 드릴게요."
      footer={
        <Button disabled={pending} onClick={() => login()}>
          이수내역 불러오기
        </Button>
      }
    >
      <form onSubmit={login} className="flex flex-col gap-3">
        <TextField
          label="학번"
          inputMode="numeric"
          autoComplete="username"
          placeholder="예: 2471002"
          value={studentNo}
          onChange={(e) => {
            setStudentNo(e.target.value);
            setInputError(null);
          }}
          error={error}
        />
      </form>
      <Notice>
        지금은 <b>목데이터</b>로 동작해요. 종합정보시스템에 로그인하지 않고, 아래 시연용 학번 중
        하나를 고르면 돼요.
      </Notice>
      <div role="radiogroup" aria-label="시연용 학번" className="flex flex-col gap-2">
        {(mock.data ?? []).map((m) => (
          <OptionCard
            key={m.id}
            selected={studentNo === m.id}
            onSelect={() => {
              setStudentNo(m.id);
              setInputError(null);
              loginMutation.reset();
            }}
            title={`${m.id} · ${m.name}`}
            description={`${m.admission_unit} · ${m.label}${m.day_night === "야간" ? " · 야간" : ""}`}
          />
        ))}
      </div>
    </StepLayout>
  );
}
