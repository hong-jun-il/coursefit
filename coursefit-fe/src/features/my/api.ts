import { api } from "@/lib/api";
import type { StudentBrief } from "@/types/onboarding";

export type MyView = {
  student: StudentBrief;
  /** 성적·이수내역 수집·이용에 동의했는지 */
  consented: boolean;
};

export const myApi = {
  view: () => api<MyView>("/me"),
};
