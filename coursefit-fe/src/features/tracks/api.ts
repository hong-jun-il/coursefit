import { api } from "@/lib/api";
import type { TrackDetail } from "@/types/track";

export const tracksApi = {
  detail: (id: string) => api<TrackDetail>(`/tracks/${encodeURIComponent(id)}`),
};
