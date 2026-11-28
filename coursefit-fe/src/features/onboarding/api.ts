import { api } from "@/lib/api";
import type { FlowState, StepBody, StepId, StudentBrief, TestView } from "@/types/onboarding";

export const onboardingApi = {
  login: (studentNo: string, password: string) =>
    api<{ student: StudentBrief; consented: boolean; state: FlowState }>("/auth/login", {
      method: "POST",
      body: { student_no: studentNo, password },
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
