import { api } from "@/lib/api";
import type {
  FlowState,
  MockStudent,
  StepBody,
  StepId,
  StudentBrief,
  TestView,
} from "@/types/onboarding";

export const onboardingApi = {
  mockStudents: () => api<MockStudent[]>("/auth/mock-students"),
  login: (studentNo: string, consent: boolean) =>
    api<{ student: StudentBrief; state: FlowState }>("/auth/login", {
      method: "POST",
      body: { student_no: studentNo, consent },
    }),
  reset: () => api<{ ok: boolean }>("/auth/reset", { method: "POST" }),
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
