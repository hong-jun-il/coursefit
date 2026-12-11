import { create } from "zustand";

type RoadmapState = {
  /** 보고 있는 로드맵. null이면 대표 로드맵 */
  selected: number | null;
  select: (id: number | null) => void;
  /** 선배 로드맵에서 가져오는 중이면, 새로 만들 로드맵의 이름. 선배 로드맵 화면에서 고르면 만들어진다 */
  importing: string | null;
  setImporting: (name: string | null) => void;
  /** 로그아웃할 때 처음으로 되돌린다 */
  reset: () => void;
};

/** 로드맵 여러 개를 오갈 때 화면끼리 주고받는 상태. */
export const useRoadmapStore = create<RoadmapState>((set) => ({
  selected: null,
  select: (selected) => set({ selected }),
  importing: null,
  setImporting: (importing) => set({ importing }),
  reset: () => set({ selected: null, importing: null }),
}));
