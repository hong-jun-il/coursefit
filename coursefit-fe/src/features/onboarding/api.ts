import { api } from "@/lib/api";
import type {
  DemoPersona,
  FlowState,
  StepBody,
  StepId,
  StudentBrief,
  TestView,
} from "@/types/onboarding";

export const onboardingApi = {
  /**
   * 계정을 확인한다. 종정시 계정은 동의하기 전에는 확인만 하고(session이 null),
   * 동의한 뒤 consent를 true로 다시 보내면 이수내역을 읽고 session을 준다.
   */
  login: (studentNo: string, password: string, consent = false) =>
    api<{
      student: StudentBrief | null;
      consented: boolean;
      state: FlowState | null;
      /** 이후 요청에 실어 보낼 값. lib/session에 넣어 둔다 */
      session: string | null;
    }>("/auth/login", {
      method: "POST",
      body: { student_no: studentNo, password, consent },
    }),
  /** 데모로 둘러보기를 쓸 수 있는지 (서버의 DEMO_LOGIN) */
  demoAvailable: () => api<{ enabled: boolean }>("/auth/demo"),
  /** 종정시 계정 없이 가상 학생으로 들어온다. 누를 때마다 새 가상 학생이다 */
  demo: (persona: DemoPersona) =>
    api<{ student: StudentBrief; consented: true; state: FlowState; session: string }>(
      "/auth/demo",
      { method: "POST", body: { persona } },
    ),
  consent: () => api<FlowState>("/onboarding/consent", { method: "POST" }),
  me: () => api<{ student: StudentBrief; state: FlowState; roadmaps: unknown[] }>("/me"),
  state: () => api<FlowState>("/onboarding/state"),
  step: <T>(step: StepId) => api<T>(`/onboarding/steps/${step}`),
  submit: (step: StepId, body: StepBody = {}) =>
    api<FlowState>(`/onboarding/steps/${step}`, { method: "POST", body }),
  answer: (no: number, value: number) =>
    api<TestView>("/onboarding/test/answers", { method: "POST", body: { no, value } }),
  chooseTypes: (types: string[]) =>
    api<TestView>("/onboarding/test/choose", { method: "POST", body: { types } }),
  resetTest: () => api<TestView>("/onboarding/test/reset", { method: "POST" }),
};
