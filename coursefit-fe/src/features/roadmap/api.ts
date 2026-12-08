import { api } from "@/lib/api";
import type {
  AddItemBody,
  CourseOptions,
  NamedOptions,
  OtherTracks,
  RoadmapView,
  SimulateResult,
  TrackChangeOptions,
} from "@/types/roadmap";

const options = (year: number, term: number, tab: string, q: string) =>
  `/roadmap/add-options?year=${year}&term=${term}&tab=${tab}&q=${encodeURIComponent(q)}`;

export const roadmapApi = {
  view: () => api<RoadmapView>("/roadmap"),
  removeItem: (body: { year: number; term: number; index: number; name: string }) =>
    api<{ ok: boolean }>("/roadmap/items/remove", { method: "POST", body }),
  courseOptions: (year: number, term: number, q: string) =>
    api<CourseOptions>(options(year, term, "course", q)),
  namedOptions: (year: number, term: number, tab: "program" | "certificate", q: string) =>
    api<NamedOptions>(options(year, term, tab, q)),
  addItem: (body: AddItemBody) => api<{ ok: boolean }>("/roadmap/items", { method: "POST", body }),
  /** 로드맵 끝에 빈 학기 하나를 더한다. 더한 학기를 돌려준다 */
  addTerm: () => api<{ year: number; term: number }>("/roadmap/terms", { method: "POST" }),
  removeTerm: (body: { year: number; term: number }) =>
    api<{ ok: boolean }>("/roadmap/terms/remove", { method: "POST", body }),
  trackChange: () => api<TrackChangeOptions>("/roadmap/track-change"),
  otherTracks: () => api<OtherTracks>("/roadmap/track-change/units"),
  simulate: (body: { type: string; track1: string; track2: string | null }) =>
    api<SimulateResult>("/graduation/simulate", { method: "POST", body }),
};
