import { api } from "@/lib/api";
import type { HomeView } from "@/types/home";

export const homeApi = {
  view: () => api<HomeView>("/home"),
};
