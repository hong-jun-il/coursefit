import { api } from "@/lib/api";
import type {
  CareersGroup,
  CareersView,
  Marks,
  RankingScope,
  RankingSort,
  RankingView,
  SavedView,
  SeniorDetail,
  SeniorGroup,
  ShareSettings,
  ShareSettingsView,
  TakeResult,
  ThisTermView,
} from "@/types/seniors";

export const seniorsApi = {
  ranking: (scope: RankingScope, sort: RankingSort, offset: number) =>
    api<RankingView>(`/seniors/ranking?scope=${scope}&sort=${sort}&offset=${offset}`),
  thisTerm: (group: SeniorGroup, at: { year: number; term: number } | null) =>
    api<ThisTermView>(
      `/seniors/term?group=${group}${at ? `&year=${at.year}&term=${at.term}` : ""}`,
    ),
  careers: (group: CareersGroup) => api<CareersView>(`/seniors/careers?group=${group}`),
  saved: () => api<SavedView>("/seniors/saved"),
  detail: (id: number) => api<SeniorDetail>(`/seniors/${id}`),
  save: (id: number, on: boolean) =>
    api<Marks>(`/seniors/${id}/saved`, { method: "PUT", body: { on } }),
  take: (id: number, at: { year: number; term: number; index: number }) =>
    api<TakeResult>(`/seniors/${id}/take`, { method: "POST", body: at }),
  settings: () => api<ShareSettingsView>("/seniors/me"),
  saveSettings: (body: ShareSettings) =>
    api<ShareSettingsView>("/seniors/me", { method: "PUT", body }),
};
