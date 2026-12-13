import type { StepId } from "@/types/onboarding";

/** TanStack Query 캐시 키. 한곳에 모아 두어 키가 어긋나지 않게 한다. */
export const queryKeys = {
  me: ["me"] as const,
  demoAvailable: ["auth", "demo"] as const,
  home: ["home"] as const,
  roadmap: ["roadmap"] as const,
  /** id가 null이면 대표 로드맵 */
  roadmapView: (id: number | null) => ["roadmap", "view", id] as const,
  trackChange: ["roadmap", "track-change"] as const,
  otherTracks: ["roadmap", "track-change", "units"] as const,
  // roadmap으로 시작하므로, 로드맵을 다시 받게 하면 담기 시트의 목록도 함께 다시 받는다
  addOptions: (roadmapId: number, year: number, term: number, tab: string, query: string) =>
    ["roadmap", "add-options", roadmapId, year, term, tab, query] as const,
  // seniors로 시작하므로, 저장하거나 담은 뒤 seniors를 다시 받게 하면 랭킹·저장함·상세가 함께 새로워진다
  seniors: ["seniors"] as const,
  seniorRanking: (scope: string) => ["seniors", "ranking", scope] as const,
  seniorTerm: (group: string, term: string) => ["seniors", "term", group, term] as const,
  seniorCareers: (group: string) => ["seniors", "careers", group] as const,
  seniorSaved: ["seniors", "saved"] as const,
  senior: (id: number) => ["seniors", "detail", id] as const,
  shareSettings: ["seniors", "me"] as const,
  programs: (filter: string) => ["programs", filter] as const,
  program: (id: number) => ["programs", "detail", id] as const,
  notices: (category: string, query: string) => ["notices", category, query] as const,
  // community로 시작하므로, 글이나 댓글을 고친 뒤 community를 다시 받게 하면 목록·상세·내 글이 함께 새로워진다
  community: ["community"] as const,
  communityTracks: ["community", "tracks"] as const,
  communityFeed: (track: string | null) => ["community", "feed", track] as const,
  communityPost: (id: number) => ["community", "post", id] as const,
  communityMine: (tab: string) => ["community", "mine", tab] as const,
  communityMe: ["community", "me"] as const,
  communityNickname: (name: string) => ["community", "nickname", name] as const,
  flowState: ["onboarding", "state"] as const,
  step: (step: StepId) => ["onboarding", "step", step] as const,
};
