import { create } from "zustand";
import type { RankingScope, RankingSort } from "@/types/seniors";

export type SeniorsTab = "now" | "ranking" | "saved";
export type TermAt = { year: number; term: number };

type SeniorsTabState = {
  tab: SeniorsTab;
  setTab: (tab: SeniorsTab) => void;
  /** 이번 학기 탭에서 보는 학기. 고르지 않았으면 지금 내 학기 */
  term: TermAt | null;
  setTerm: (term: TermAt | null) => void;
  /** 랭킹의 범위 */
  scope: RankingScope;
  setScope: (scope: RankingScope) => void;
  /** 랭킹의 정렬 */
  sort: RankingSort;
  setSort: (sort: RankingSort) => void;
  /** 로그아웃할 때 처음으로 되돌린다 */
  reset: () => void;
};

const START = { tab: "now", term: null, scope: "division", sort: "saves" } as const;

/** 선배 로드맵에서 보고 있는 것. 다른 화면에서 원하는 탭을 바로 열 수 있게 화면 밖에 둔다. */
export const useSeniorsTabStore = create<SeniorsTabState>((set) => ({
  ...START,
  setTab: (tab) => set({ tab }),
  setTerm: (term) => set({ term }),
  setScope: (scope) => set({ scope }),
  setSort: (sort) => set({ sort }),
  reset: () => set(START),
}));
