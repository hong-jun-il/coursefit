import { api } from "@/lib/api";
import type {
  Marks,
  RankingScope,
  RankingView,
  SavedView,
  SeniorDetail,
  ShareSettings,
  ShareSettingsView,
  TakeResult,
} from "@/types/seniors";

export const seniorsApi = {
  ranking: (scope: RankingScope) => api<RankingView>(`/seniors/ranking?scope=${scope}`),
  saved: () => api<SavedView>("/seniors/saved"),
  detail: (id: number) => api<SeniorDetail>(`/seniors/${id}`),
  mark: (id: number, kind: "saved" | "liked", on: boolean) =>
    api<Marks>(`/seniors/${id}/${kind}`, { method: "PUT", body: { on } }),
  take: (id: number, at: { year: number; term: number; index: number }) =>
    api<TakeResult>(`/seniors/${id}/take`, { method: "POST", body: at }),
  settings: () => api<ShareSettingsView>("/seniors/me"),
  saveSettings: (body: ShareSettings) =>
    api<ShareSettingsView>("/seniors/me", { method: "PUT", body }),
};
