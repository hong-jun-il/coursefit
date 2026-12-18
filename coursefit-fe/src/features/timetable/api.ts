import { api } from "@/lib/api";
import type { ImportResult, LectureQuery, LecturesView, TimetableView } from "@/types/timetable";

export const timetableApi = {
  view: (term: string | null) => api<TimetableView>(`/timetable${term ? `?term=${term}` : ""}`),
  lectures: (term: string, query: LectureQuery, offset: number) => {
    const params = new URLSearchParams({ term, q: query.q, offset: String(offset) });
    if (query.track) params.set("track", query.track);
    query.grades.forEach((grade) => params.append("grades", String(grade)));
    query.groups.forEach((group) => params.append("groups", group));
    return api<LecturesView>(`/timetable/lectures?${params}`);
  },
  add: (term: string, lectureId: number) =>
    api<TimetableView>("/timetable/sections", {
      method: "POST",
      body: { term, lecture_id: lectureId },
    }),
  remove: (term: string, lectureId: number) =>
    api<TimetableView>("/timetable/sections/remove", {
      method: "POST",
      body: { term, lecture_id: lectureId },
    }),
  importRoadmap: (term: string) =>
    api<ImportResult>("/timetable/import", { method: "POST", body: { term } }),
};
