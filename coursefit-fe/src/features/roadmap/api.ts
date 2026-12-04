import { api } from "@/lib/api";
import type { RoadmapView, SimulateResult, TrackChangeOptions } from "@/types/roadmap";

export const roadmapApi = {
  view: () => api<RoadmapView>("/roadmap"),
  removeItem: (body: { year: number; term: number; index: number; name: string }) =>
    api<{ ok: boolean }>("/roadmap/items/remove", { method: "POST", body }),
  trackChange: () => api<TrackChangeOptions>("/roadmap/track-change"),
  simulate: (body: { type: string; track1: string; track2: string | null }) =>
    api<SimulateResult>("/graduation/simulate", { method: "POST", body }),
};
