"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { StepLayout } from "@/components/layout/StepLayout";
import { Button, Card, Notice, OptionCard, PasswordField, Row, TextField } from "@/components/ui";
import { useOnboardingHeader } from "@/hooks/useOnboardingHeader";
import { ApiError } from "@/lib/api";
import { queryKeys } from "@/lib/queryKeys";
import { clearStudentId, setStudentId } from "@/lib/session";
import { hangulToKeys } from "@/utils/hangulKeys";
import { onboardingApi } from "./api";
import { DemoLogin } from "./components/DemoLogin";
import { ImportProgress } from "./components/ImportProgress";

type Phase = "login" | "consent" | "loading" | "failed";

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * 3a-1 종정시 로그인 → 3a-0 수집·이용 동의 → 3a-1a 불러오는 중.
 * 실패 상태: 3a-1b 로그인 실패, 3a-1c 불러오기 실패.
 */
export function LoginScreen() {
  const router = useRouter();
  const client = useQueryClient();
  const [phase, setPhase] = useState<Phase>("login");
  const [studentNo, setStudentNo] = useState("");
  const [password, setPassword] = useState("");
  const [inputError, setInputError] = useState<string | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [stage, setStage] = useState(1);
  const cancelled = useRef(false);
  /** 종정시 계정이고 아직 이수내역을 읽지 않았다 (동의한 뒤에 읽는다). */
  const importPending = useRef(false);

  /** 동의를 남기고 이수내역과 졸업요건 판정을 불러온 뒤 다음 화면으로 간다. */
  const startImport = async (secret = password) => {
    cancelled.current = false;
    setPhase("loading");
    setStage(1);
    try {
      if (importPending.current) {
        const { session } = await onboardingApi.login(studentNo.trim(), secret, true);
        if (!session) throw new Error("no session");
        if (cancelled.current) return;
        setStudentId(session);
        importPending.current = false;
      }
      const [state] = await Promise.all([onboardingApi.consent(), wait(600)]);
      client.setQueryData(queryKeys.flowState, state);
      if (cancelled.current) return;
      setStage(2);
      if (state.current) {
        // 첫 화면이 쓸 데이터(졸업요건 판정 포함)를 미리 받아 둔다.
        const [first] = await Promise.all([onboardingApi.step(state.current), wait(500)]);
        client.setQueryData(queryKeys.step(state.current), first);
      }
      if (cancelled.current) return;
      router.push(state.completed ? "/home" : "/onboarding/flow");
      // 이 화면은 숨겨진 채 남아 있을 수 있어서, 넘어간 뒤에는 처음 상태로 되돌려 둔다.
      setTimeout(() => {
        setPhase("login");
        setPassword("");
        setAgreed(false);
      }, 1000);
    } catch {
      if (!cancelled.current) setPhase("failed");
    }
  };

  const loginMutation = useMutation({
    mutationFn: (secret: string) => onboardingApi.login(studentNo.trim(), secret),
    onSuccess: ({ consented, session }, secret) => {
      importPending.current = session === null;
      if (session) setStudentId(session);
      if (consented) void startImport(secret);
      else setPhase("consent");
    },
    onError: () => setPassword(""),
  });

  const backToLogin = () => {
    cancelled.current = true;
    clearStudentId();
    setPhase("login");
  };
  useOnboardingHeader(phase === "consent" ? backToLogin : undefined);

  const failure = loginMutation.error;
  // 401은 틀린 비밀번호, 429는 여러 번 틀려 잠시 막힌 것이다. 까닭은 서버가 알려 준다.
  const loginFailed =
    failure instanceof ApiError && (failure.status === 401 || failure.status === 429);
  const loginError =
    inputError ??
    (loginFailed
      ? failure.message
      : failure
        ? "종정시에 연결하지 못했어요. 잠시 뒤에 다시 시도해 주세요."
        : null);

  const login = (event?: FormEvent) => {
    event?.preventDefault();
    if (!studentNo.trim() || !password) return setInputError("아이디와 비밀번호를 입력해 주세요.");
    setInputError(null);
    // 한글을 조합하던 중에 엔터를 누르면 한글이 남아 있을 수 있다
    const secret = hangulToKeys(password);
    setPassword(secret);
    loginMutation.mutate(secret);
  };

  if (phase === "consent") {
    return (
      <StepLayout
        title={"이수내역을 불러오려면\n동의가 필요해요"}
        footer={
          <>
            <p className="text-muted text-center text-[13px]">
              동의하지 않으면 서비스를 쓸 수 없어요.
            </p>
            <Button disabled={!agreed} onClick={() => startImport()}>
              동의하고 계속하기
            </Button>
          </>
        }
      >
        <Card>
          <Row label="가져오는 정보" value="학적 · 수강 · 성적 · 트랙" />
          <Row label="쓰는 곳" value="졸업요건 계산, 로드맵 추천, 학과 통계" />
          <Row label="보관 기간" value="탈퇴하면 바로 삭제" />
          <Row label="비밀번호" value="저장하지 않아요" />
        </Card>
        <OptionCard
          role="checkbox"
          selected={agreed}
          onSelect={() => setAgreed(!agreed)}
          title="(필수) 성적·이수내역 수집·이용 동의"
        />
        {/* 온보딩으로 돌아올 때 처음부터 다시 하지 않게 새 창으로 연다 */}
        <a
          href="/my/privacy"
          target="_blank"
          rel="noopener"
          className="text-muted self-center py-2 text-sm font-semibold underline underline-offset-2"
        >
          개인정보 처리방침
        </a>
      </StepLayout>
    );
  }

  if (phase === "loading") {
    return (
      <StepLayout
        title={"이수내역을\n불러오고 있어요"}
        description="보통 10초 안에 끝나요. 화면을 닫지 말아 주세요."
        footer={
          <>
            <Button variant="text" onClick={backToLogin}>
              취소
            </Button>
            <Button variant="secondary" disabled>
              불러오는 중…
            </Button>
          </>
        }
      >
        <ImportProgress active={stage} />
      </StepLayout>
    );
  }

  if (phase === "failed") {
    return (
      <StepLayout
        title={"이수내역을\n불러오지 못했어요"}
        description="종정시가 응답하지 않아요. 잠시 뒤에 다시 시도해 주세요."
        footer={<Button onClick={() => startImport()}>다시 시도</Button>}
      >
        <Card title="계속 안 되면">
          <ul className="flex flex-col gap-2.5">
            {["종정시가 점검 중인지 확인해 주세요", "와이파이나 데이터 연결을 확인해 주세요"].map(
              (line) => (
                <li key={line} className="flex items-start gap-2.5 text-[15px] leading-normal">
                  <span aria-hidden className="bg-primary mt-2 size-1.5 flex-none rounded-full" />
                  {line}
                </li>
              ),
            )}
          </ul>
        </Card>
      </StepLayout>
    );
  }

  return (
    <StepLayout
      title={"안녕하세요 :)\n종정시 계정으로 시작해요"}
      description="이수 과목을 불러와서 졸업요건에 맞는 로드맵을 먼저 만들어드릴게요."
      footer={
        <>
          <Button disabled={loginMutation.isPending} onClick={() => login()}>
            이수내역 불러오기
          </Button>
          {/* 데모는 주 버튼 바로 아래에 버튼 하나로 두고, 고르는 것은 창에서 한다 */}
          <DemoLogin disabled={loginMutation.isPending} />
        </>
      }
    >
      <form onSubmit={login} className="flex flex-col gap-[18px] pt-2">
        <TextField
          label="아이디 (학번)"
          inputMode="numeric"
          autoComplete="username"
          value={studentNo}
          onChange={(e) => {
            setStudentNo(e.target.value);
            setInputError(null);
          }}
        />
        <PasswordField
          value={password}
          onChange={(value) => {
            setPassword(value);
            setInputError(null);
            loginMutation.reset();
          }}
          error={loginError}
        />
        {/* 엔터로도 제출되도록 숨은 제출 버튼을 둔다. */}
        <button type="submit" className="sr-only" tabIndex={-1}>
          이수내역 불러오기
        </button>
      </form>
      {loginFailed ? (
        <p className="text-muted text-[13.5px] leading-normal">
          비밀번호를 잊었다면 종정시에서 다시 설정해 주세요.
        </p>
      ) : (
        <Notice>
          한성대학교 종합정보시스템 계정이에요. 비밀번호는 <b>저장하지 않고</b> 이수내역을 불러올
          때만 써요.
        </Notice>
      )}
    </StepLayout>
  );
}
