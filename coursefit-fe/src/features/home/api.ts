import { api } from "@/lib/api";
import type {
  HomeView,
  NoticeCategory,
  NoticesView,
  ProgramDetailView,
  ProgramFilter,
  ProgramsView,
} from "@/types/home";

export const homeApi = {
  view: () => api<HomeView>("/home"),
  programs: (filter: ProgramFilter) => api<ProgramsView>(`/programs?filter=${filter}`),
  program: (id: number) => api<ProgramDetailView>(`/programs/${id}`),
  setProgramSaved: (id: number, saved: boolean) =>
    api<{ id: number; saved: boolean }>(`/programs/${id}/saved`, {
      method: "PUT",
      body: { saved },
    }),
  notices: (category: NoticeCategory, query: string) =>
    api<NoticesView>(`/notices?category=${category}&q=${encodeURIComponent(query)}`),
};
