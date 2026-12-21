import { api, ApiError } from "@/lib/api";
import type {
  AccountsView,
  ActivityDetail,
  ActivityMode,
  ActivityStats,
  AdminBrief,
  AdminMe,
  Certification,
  CertificationView,
  College,
  CurriculumView,
  DemandView,
  DoneReport,
  Graduation,
  GraduationView,
  HistoryItem,
  JobsView,
  PendingReport,
  PlanItem,
  PlanPreview,
  ReportCounts,
  ReportDetail,
  ReportKind,
  RoleInput,
  TrackStats,
} from "@/types/admin";

type Options = Parameters<typeof api>[1];
type Ok = { ok: boolean };
/** 비어 있는 값은 주소에 적지 않는다 */
export type Params = Record<string, string | number | null | undefined>;

/** 주소의 ? 뒤. 비어 있는 값은 빼고, 하나도 없으면 빈 글자다. */
export function search(params: Params): string {
  const filled = Object.entries(params).filter(
    ([, v]) => v !== null && v !== undefined && v !== "",
  );
  const query = new URLSearchParams(filled.map(([k, v]) => [k, String(v)])).toString();
  return query ? `?${query}` : "";
}

/**
 * 로그인한 관리자의 요청. 누구인지는 브라우저가 쿠키로 보낸다 (자바스크립트로는 읽을 수 없다).
 * 로그인이 풀렸으면 로그인 화면을 새로 연다. 화면을 새로 열어 받아 둔 데이터도 함께 사라진다.
 */
async function call<T>(path: string, options?: Options): Promise<T> {
  try {
    return await api<T>(`/admin${path}`, options);
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) window.location.replace("/admin/login");
    throw error;
  }
}

const post = <T = Ok>(path: string, body: unknown = {}) => call<T>(path, { method: "POST", body });
const put = <T = Ok>(path: string, body: unknown) => call<T>(path, { method: "PUT", body });

/** 엑셀 파일의 주소. 링크로 열면 바로 내려받는다. */
export const fileUrl = (path: string, params: Params) => `/api/admin${path}${search(params)}`;

export type StatsFilter = {
  cohort: number | null;
  college: string | null;
  division?: string | null;
  unit?: string | null;
  lane?: string | null;
  mode?: ActivityMode;
};
export type DemandFilter = { term: string | null; division: string | null; unit: string | null };

export const adminApi = {
  // 로그인 전의 요청은 401이 "틀렸다"는 뜻이라 call을 쓰지 않는다
  login: (email: string, password: string) =>
    api<Ok>("/admin/login", { method: "POST", body: { email, password } }),
  link: (token: string) => api<AdminBrief>("/admin/link", { method: "POST", body: { token } }),
  setPassword: (token: string, password: string) =>
    api<Ok>("/admin/link/password", { method: "POST", body: { token, password } }),
  logout: () => api<Ok>("/admin/logout", { method: "POST" }),
  me: () => call<AdminMe>("/me"),
  units: () => call<{ colleges: College[] }>("/units"),

  accounts: () => call<AccountsView>("/accounts"),
  invite: (body: RoleInput & { email: string }) =>
    post<{ id: number; token: string }>("/accounts", body),
  changeAccount: (id: number, body: RoleInput) => put(`/accounts/${id}`, body),
  newLink: (id: number) => post<{ token: string }>(`/accounts/${id}/link`),
  removeAccount: (id: number) => post(`/accounts/${id}/remove`),

  pendingReports: (q: string) =>
    call<{ counts: ReportCounts; items: PendingReport[] }>(
      `/reports${search({ tab: "pending", q })}`,
    ),
  doneReports: (q: string) =>
    call<{ counts: ReportCounts; items: DoneReport[] }>(`/reports${search({ tab: "done", q })}`),
  report: (kind: ReportKind, id: number) => call<ReportDetail>(`/reports/${kind}/${id}`),
  resolveReport: (kind: ReportKind, id: number, removeFor: string | null) =>
    post(`/reports/${kind}/${id}`, { remove: removeFor !== null, reason: removeFor }),
  /** 방금 한 처리를 없던 것으로 한다. 신고는 다시 처리 전이 된다 */
  undoReport: (kind: ReportKind, id: number) => post(`/reports/${kind}/${id}/undo`),
  restoreReport: (kind: ReportKind, id: number) => post(`/reports/${kind}/${id}/restore`),

  graduation: () => call<GraduationView>("/graduation"),
  addGraduation: (cohort_from: number) => post("/graduation", { cohort_from }),
  // 기준을 고치는 요청에는 고치기 시작할 때 읽은 version을 함께 보낸다.
  // 그 사이에 다른 관리자가 저장했으면 덮어쓰지 않고 409가 온다
  saveGraduation: (cohort: number, version: number, body: Graduation) =>
    put(`/graduation/${cohort}${search({ version })}`, body),
  applyGraduation: (cohort: number, version: number, body: Graduation) =>
    post(`/graduation/${cohort}/apply${search({ version })}`, body),
  discardGraduation: (cohort: number, version: number) =>
    post(`/graduation/${cohort}/discard${search({ version })}`),
  graduationHistory: () => call<{ items: HistoryItem[] }>("/graduation/history"),
  restoreGraduation: (key: string, version: number, id: number) =>
    post(`/graduation/${key}/restore${search({ version })}`, { id }),

  certification: (unit: string) => call<CertificationView>(`/certification/${unit}`),
  saveCertification: (unit: string, version: number, body: Certification) =>
    put(`/certification/${unit}${search({ version })}`, body),
  applyCertification: (unit: string, version: number) =>
    post(`/certification/${unit}/apply${search({ version })}`),
  discardCertification: (unit: string, version: number) =>
    post(`/certification/${unit}/discard${search({ version })}`),
  certificationHistory: (unit: string) =>
    call<{ items: HistoryItem[] }>(`/certification/${unit}/history`),
  restoreCertification: (unit: string, version: number, id: number) =>
    post(`/certification/${unit}/restore${search({ version })}`, { id }),

  curriculum: (unit: string, cohort: number) =>
    call<CurriculumView>(`/curriculum/${unit}${search({ cohort })}`),
  previewCurriculum: (unit: string, cohort: number, items: PlanItem[]) =>
    post<PlanPreview>(`/curriculum/${unit}/preview${search({ cohort })}`, { items }),
  saveCurriculum: (unit: string, cohort: number, version: number, items: PlanItem[]) =>
    put(`/curriculum/${unit}${search({ cohort, version })}`, { items }),
  curriculumHistory: (unit: string, cohort: number) =>
    call<{ items: HistoryItem[] }>(`/curriculum/${unit}/history${search({ cohort })}`),
  restoreCurriculum: (unit: string, cohort: number, version: number, id: number) =>
    post(`/curriculum/${unit}/restore${search({ cohort, version })}`, { id }),

  demand: (filter: DemandFilter) => call<DemandView>(`/demand${search(filter)}`),

  trackStats: (filter: StatsFilter) => call<TrackStats>(`/stats/tracks${search(filter)}`),
  activityStats: (filter: StatsFilter) => call<ActivityStats>(`/stats/activities${search(filter)}`),
  activity: (lane: string, name: string, filter: StatsFilter) =>
    call<ActivityDetail>(`/stats/activity${search({ ...filter, lane: null, kind: lane, name })}`),

  jobs: () => call<JobsView>("/jobs"),
  runPhotos: () => post("/jobs/photos/run"),
};
