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
  mdOptions: ["roadmap", "md-options"] as const,
  // roadmap으로 시작하므로, 로드맵을 다시 받게 하면 담기 시트의 목록도 함께 다시 받는다
  addOptions: (roadmapId: number, year: number, term: number, tab: string, query: string) =>
    ["roadmap", "add-options", roadmapId, year, term, tab, query] as const,
  retry: (roadmapId: number, code: string | null, name: string) =>
    ["roadmap", "retry", roadmapId, code, name] as const,
  kmooc: (roadmapId: number, year: number, term: number, query: string) =>
    ["roadmap", "kmooc", roadmapId, year, term, query] as const,
  // seniors로 시작하므로, 저장하거나 담은 뒤 seniors를 다시 받게 하면 랭킹·저장함·상세가 함께 새로워진다
  seniors: ["seniors"] as const,
  seniorRanking: (scope: string, sort: string) => ["seniors", "ranking", scope, sort] as const,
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
  // chat으로 시작하므로, 웹소켓이 다시 붙은 뒤 chat을 다시 받게 하면 놓친 것이 모두 채워진다
  chat: ["chat"] as const,
  chatMe: ["chat", "me"] as const,
  chatRooms: ["chat", "rooms"] as const,
  chatRoom: (id: number) => ["chat", "room", id] as const,
  // timetable로 시작하므로, 담거나 뺀 뒤 timetable을 다시 받게 하면 내 시간표와 강의 목록이 함께 새로워진다
  timetable: ["timetable"] as const,
  timetableView: (term: string | null) => ["timetable", "view", term] as const,
  timetableLectures: (term: string, filter: string) =>
    ["timetable", "lectures", term, filter] as const,
  timetableRecommend: (term: string | null) => ["timetable", "recommend", term] as const,
  flowState: ["onboarding", "state"] as const,
  track: (id: string) => ["track", id] as const,
  step: (step: StepId) => ["onboarding", "step", step] as const,

  // 관리자 화면. 같은 갈래로 시작하는 것을 다시 받게 하면 목록과 상세, 이력이 함께 새로워진다
  adminMe: ["admin", "me"] as const,
  adminUnits: ["admin", "units"] as const,
  adminAccounts: ["admin", "accounts"] as const,
  adminReports: ["admin", "reports"] as const,
  adminReportList: (tab: string, query: string) => ["admin", "reports", tab, query] as const,
  adminReport: (kind: string, id: number) => ["admin", "reports", "detail", kind, id] as const,
  adminGraduation: ["admin", "graduation"] as const,
  adminCertification: (unit: string) => ["admin", "certification", unit] as const,
  adminCurriculum: (unit: string, cohort: number) => ["admin", "curriculum", unit, cohort] as const,
  /** 기준마다의 이력. 기준의 키 뒤에 붙인다 */
  adminHistory: (of: readonly unknown[]) => [...of, "history"] as const,
  adminDemand: (filter: object) => ["admin", "demand", filter] as const,
  adminStats: (tab: string, filter: object) => ["admin", "stats", tab, filter] as const,
  adminJobs: ["admin", "jobs"] as const,
};
