import { api } from "@/lib/api";
import type { StudentBrief } from "@/types/onboarding";

export type MyView = {
  student: StudentBrief;
  /** 성적·이수내역 수집·이용에 동의했는지 */
  consented: boolean;
};

export const myApi = {
  view: () => api<MyView>("/me"),
  /** 서버가 들고 있던 이수내역을 지운다 */
  logout: () => api<{ ok: boolean }>("/auth/logout", { method: "POST" }),
};
