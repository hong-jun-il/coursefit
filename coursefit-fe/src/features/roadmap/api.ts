import { api } from "@/lib/api";
import type {
  AddItemBody,
  CourseOptions,
  MdOption,
  KmoocCourse,
  NamedOptions,
  OtherTracks,
  RetryOptions,
  RecognitionBody,
  RecognitionOptions,
  RoadmapView,
  SimulateResult,
  TermAt,
  TrackChangeOptions,
} from "@/types/roadmap";

const options = (roadmapId: number, at: TermAt, tab: string, q: string) =>
  `/roadmap/add-options?roadmap_id=${roadmapId}&year=${at.year}&term=${at.term}&tab=${tab}&q=${encodeURIComponent(q)}`;

const post = <T>(path: string, body?: unknown) => api<T>(path, { method: "POST", body });
const put = <T>(path: string, body?: unknown) => api<T>(path, { method: "PUT", body });

/** roadmap_id를 안 보내면 대표 로드맵을 고친다. */
export const roadmapApi = {
  /** id가 null이면 대표 로드맵 */
  view: (id: number | null) => api<RoadmapView>(id === null ? "/roadmap" : `/roadmap?id=${id}`),
  removeItem: (body: TermAt & { index: number; name: string; roadmap_id?: number }) =>
    post<{ ok: boolean }>("/roadmap/items/remove", body),
  courseOptions: (roadmapId: number, at: TermAt, q: string) =>
    api<CourseOptions>(options(roadmapId, at, "course", q)),
  /** 지난 학기에 못 들은 과목을 다시 담을 수 있는 학기 */
  retry: (roadmapId: number, code: string | null, name: string) =>
    api<RetryOptions>(
      `/roadmap/retry?roadmap_id=${roadmapId}&name=${encodeURIComponent(name)}${code ? `&code=${encodeURIComponent(code)}` : ""}`,
    ),
  namedOptions: (roadmapId: number, at: TermAt, tab: "program" | "certificate", q: string) =>
    api<NamedOptions>(options(roadmapId, at, tab, q)),
  recognitionOptions: (roadmapId: number, at: TermAt) =>
    api<RecognitionOptions>(options(roadmapId, at, "recognition", "")),
  /** 학점 인정 과정을 담는다. index를 주면 담아 둔 항목의 학점을 고친다 */
  putRecognition: (body: RecognitionBody) =>
    post<TermAt & { index: number }>("/roadmap/recognition", body),
  /** 담을 수 있는 K-MOOC 강좌. 찾는 말이 없으면 한성대 강좌다 */
  kmoocCourses: (roadmapId: number, at: TermAt, q: string) =>
    api<{ courses: KmoocCourse[] }>(
      `/roadmap/kmooc?roadmap_id=${roadmapId}&year=${at.year}&term=${at.term}&q=${encodeURIComponent(q)}`,
    ),
  addKmooc: (roadmapId: number, at: TermAt, course: string) =>
    post<TermAt & { index: number }>("/roadmap/kmooc", {
      roadmap_id: roadmapId,
      year: at.year,
      term: at.term,
      course,
    }),
  mdOptions: () => api<{ options: MdOption[] }>("/roadmap/md-options"),
  /** 로드맵의 MD를 고른다. null이면 뺀다 */
  setMd: (roadmapId: number, mdId: string | null) =>
    put<{ md_id: string | null }>("/roadmap/md", { roadmap_id: roadmapId, md_id: mdId }),
  /** MD 과목을 담을 수 있는 가장 가까운 앞으로의 학기에 담는다 */
  addMdCourse: (roadmapId: number, name: string) =>
    post<TermAt>("/roadmap/md/items", { roadmap_id: roadmapId, name }),
  addItem: (body: AddItemBody) => post<{ ok: boolean }>("/roadmap/items", body),
  /** 로드맵 끝에 빈 학기 하나를 더한다. 더한 학기를 돌려준다 */
  addTerm: (roadmapId: number) => post<TermAt>("/roadmap/terms", { roadmap_id: roadmapId }),
  removeTerm: (body: TermAt & { roadmap_id: number }) =>
    post<{ ok: boolean }>("/roadmap/terms/remove", body),
  /** 지난 학기에 한 활동을 적거나 지운다. 모든 로드맵에 함께 보인다 */
  addPast: (body: TermAt & { lane: string; name: string; activity?: string }) =>
    post<{ ok: boolean }>("/roadmap/past", body),
  removePast: (body: { index: number; name: string }) =>
    post<{ ok: boolean }>("/roadmap/past/remove", body),
  create: (body: {
    name: string;
    source: "copy" | "blank" | "senior";
    from_id?: number;
    shared_id?: number;
  }) => post<{ id: number; name: string; taken: number | null }>("/roadmaps", body),
  rename: (id: number, name: string) => put<{ id: number }>(`/roadmaps/${id}`, { name }),
  setMain: (id: number) => put<{ id: number }>(`/roadmaps/${id}/main`),
  remove: (id: number) => post<{ ok: boolean }>(`/roadmaps/${id}/remove`),
  trackChange: () => api<TrackChangeOptions>("/roadmap/track-change"),
  otherTracks: () => api<OtherTracks>("/roadmap/track-change/units"),
  simulate: (body: { type: string; track1: string; track2: string | null }) =>
    post<SimulateResult>("/graduation/simulate", body),
};
