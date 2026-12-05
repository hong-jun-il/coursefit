import { api } from "@/lib/api";
import type { FlowState, StepBody, StepId, StudentBrief, TestView } from "@/types/onboarding";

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
