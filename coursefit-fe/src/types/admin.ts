/** 관리자 화면(/api/admin)의 응답 모양 */
import type { LectureTime } from "./timetable";

export type AdminRole = "all" | "college" | "community";
export type AdminMenu =
  "graduation" | "curriculum" | "demand" | "stats" | "reports" | "jobs" | "accounts";

/** 로그인한 관리자. 이름은 전체 관리자면 "학사운영팀", 단과대 관리자면 단과대의 이름이다 */
export type AdminBrief = {
  name: string;
  email: string;
  role: AdminRole;
  /** 단과대 관리자가 맡은 단과대 */
  college: string | null;
  menus: AdminMenu[];
};

/** reports는 처리할 신고의 수 */
export type AdminMe = AdminBrief & { reports: number };

// ---------- 관리자 계정 ----------
export type AdminAccount = {
  id: number;
  name: string;
  email: string;
  role: AdminRole;
  college: string | null;
  mine: boolean;
  /** 비밀번호를 정했는지. 아직이면 초대만 한 계정이다 */
  joined: boolean;
  invited_at: string;
  seen_at: string | null;
};
export type AccountsView = { items: AdminAccount[]; colleges: string[] };
export type RoleInput = { role: AdminRole; college: string | null };

// ---------- 신고 ----------
export type ReportKind = "post" | "comment";
export type ReportCounts = { pending: number; done: number };
export type PendingReport = {
  kind: ReportKind;
  id: number;
  reason: string;
  text: string;
  count: number;
  at: string;
};
export type DoneReport = {
  kind: ReportKind;
  id: number;
  /** 탈퇴한 학생의 글이면 비어 있다 */
  text: string;
  reason: string;
  result: "removed" | "kept" | "restored";
  admin: string;
  at: string;
  restorable: boolean;
};
export type ReportPhoto = { url: string; width: number; height: number };
export type ReportDetail = {
  kind: ReportKind;
  id: number;
  track: string;
  created_at: string;
  title: string | null;
  body: string;
  photos: ReportPhoto[];
  /** 댓글이면 그 댓글이 달린 글 */
  post: { title: string; body: string } | null;
  /** 신고한 뒤 글쓴이가 고쳤으면, 신고 당시 내용 */
  before: string | null;
  reasons: { reason: string; count: number; details: string[] }[];
  count: number;
  /** 익명으로 쓴 글이면 비어 있다 */
  nickname: string | null;
  /** 이 학생의 글 가운데 전에 삭제한 것의 수. 익명이면 비어 있다 */
  removed: number | null;
};

// ---------- 고르는 칸 ----------
export type UnitRef = { id: string; name: string };
export type Division = { name: string; units: UnitRef[] };
export type College = { name: string; divisions: Division[] };

// ---------- 바꾼 이력 ----------
export type Change = { name: string; note: string };
export type HistoryItem = {
  /** 0이면 처음부터 있던 기준 */
  id: number;
  key: string;
  at: string | null;
  admin: string | null;
  changes: Change[];
  current: boolean;
};

// ---------- 졸업요건 ----------
export type LiberalCourse = { name: string; credits: number; bulk: boolean; alt: string | null };
type Blank = number | null;
export type Graduation = {
  total: Blank;
  conv1: [Blank, Blank];
  conv2: [Blank, Blank];
  intensive: Blank;
  basic: Blank;
  required: Blank;
  minor_required: Blank;
  liberal_basic: Blank;
  liberal_selective: Blank;
  liberal_areas: Blank;
  liberal_free: Blank;
  points: Blank;
  gpa: Blank;
  courses: LiberalCourse[];
};
export type GraduationStandard = {
  cohort_from: number;
  /** 비어 있으면 "이후" */
  cohort_to: number | null;
  /** 5명이 안 되면 비어 있다 */
  students: number | null;
  /** 학생에게 적용 중인 기준 */
  active: Graduation | null;
  /** 아직 적용하지 않은, 임시 저장한 기준 */
  draft: Graduation | null;
  /** 저장한 횟수. 고칠 때 함께 보내, 그 사이에 다른 관리자가 저장했는지 알아낸다 */
  version: number;
};
export type GraduationView = { editable: boolean; standards: GraduationStandard[] };

export type CertKind = "certificate" | "contest" | "capstone" | "thesis";
export type CertItem = {
  text: string;
  detail: string;
  kind: CertKind | null;
  /** 이 학번부터. 비어 있으면 모든 학번 */
  cohort_from: number | null;
};
export type Certification = { required: CertItem[]; optional: CertItem[]; min: number | null };
export type CertificationView = {
  unit: UnitRef & { college: string };
  students: number | null;
  active: Certification | null;
  draft: Certification | null;
  version: number;
};

// ---------- 교육과정 ----------
export type PlanSpot = { year: number; term: number };
export type PlanItem = PlanSpot & { code: string | null; name: string; must: boolean };
/** 학사팀의 편성표에 있는 과목. year와 term은 편성된 학기다 */
export type CurriculumCourse = PlanSpot & {
  code: string | null;
  name: string;
  category: string;
  credits: number;
  /** 1학기와 2학기에 놓았을 때 붙을 표시. 최근에 그 학기에 열리지 않았으면 "학기 바뀜"이나 "폐강"이다 */
  tags: [string | null, string | null];
};
export type CurriculumView = {
  unit: UnitRef & { college: string };
  cohort: number;
  cohorts: number[];
  items: PlanItem[];
  version: number;
  courses: CurriculumCourse[];
  /** 그 전 학번에 놓은 것 */
  before: { cohort: number; items: PlanItem[] } | null;
  /** 편성표대로 채운 것 */
  by_curriculum: PlanItem[];
};
export type PlanPreview = { changes: Change[]; students: number | null };

// ---------- 수강 수요 ----------
export type YearCount = { year: number; count: number };
export type DemandSection = {
  section: string;
  day_night: "주" | "야" | "합";
  times: LectureTime[];
  count: number;
};
export type OpenedCourse = {
  code: string;
  name: string;
  category: string;
  credits: number;
  sections: DemandSection[];
  /** 시간표에 담은 학생 */
  picked: number;
  per_section: number;
  /** 로드맵에 넣은 학생 */
  planned: number;
  years: YearCount[];
};
export type UnopenedCourse = PlanSpot & {
  code: string | null;
  name: string;
  category: string;
  credits: number;
  planned: number;
  years: YearCount[];
};
export type DemandView = {
  terms: { term: string; label: string }[];
  term: string;
  colleges: College[];
  division: string;
  unit: string | null;
  /** 강의시간표가 나온 학기인지 */
  released: boolean;
  opened: OpenedCourse[];
  not_opened: UnopenedCourse[];
};

// ---------- 학생 통계 ----------
export type StatsOptions = { colleges: College[]; cohorts: number[] };
export type TrackPair = {
  id: string;
  tracks: string[];
  count: number;
  percent: number;
  /** cohort가 비어 있는 것은 수가 작아 합친 나머지다 */
  cohorts: { cohort: number | null; count: number }[];
  first: { track: string | null; count: number }[];
};
export type TrackStats = StatsOptions & {
  /** 5명이 안 되면 비어 있다 */
  students: number | null;
  items: TrackPair[];
  /** 5명이 안 되어 보이지 않는 조합의 수 */
  small: number;
};
export type ActivityLane = "비교과" | "자격증" | "교외";
export type ActivityMode = "done" | "planned";
export type ActivityRow = { lane: ActivityLane; name: string; count: number };
export type ActivityStats = StatsOptions & { terms: (PlanSpot & { items: ActivityRow[] })[] };
export type ActivityDetail = {
  lane: ActivityLane;
  name: string;
  /** 5명이 안 되면 비어 있다 */
  terms: (PlanSpot & { count: number | null })[];
  pairs: { tracks: string[]; count: number }[];
};

// ---------- 자동 작업 ----------
export type JobStatus = "running" | "ok" | "check" | "failed" | "blocked";
export type JobRun = {
  id: string;
  job: string;
  label: string;
  at: string;
  status: JobStatus;
  seconds: number | null;
  saved: number | null;
  photos: number | null;
  posts: number | null;
  unread: number;
  /** 강의가 없어졌거나 많이 줄어든 전공 */
  majors: { name: string; before: number; after: number }[];
  /** 실패한 까닭 */
  note: string | null;
};
export type JobsView = {
  jobs: { name: string; label: string; times: string[]; runnable: boolean }[];
  runs: JobRun[];
};
