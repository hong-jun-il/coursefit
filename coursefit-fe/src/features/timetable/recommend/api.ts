import { api } from "@/lib/api";
import type { TimetableView } from "@/types/timetable";
import type { RecommendBody, RecommendOptions, RecommendResult } from "@/types/timetableRecommend";

export const recommendApi = {
  options: (term: string | null) =>
    api<RecommendOptions>(`/timetable/recommend${term ? `?term=${term}` : ""}`),
  recommend: (body: RecommendBody) =>
    api<RecommendResult>("/timetable/recommend", { method: "POST", body }),
  take: (term: string, lectureIds: number[]) =>
    api<TimetableView>("/timetable/recommend/take", {
      method: "POST",
      body: { term, lecture_ids: lectureIds },
    }),
};
