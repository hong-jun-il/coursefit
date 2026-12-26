import type { StudentBrief } from "./onboarding";

/** 묶음 안의 세부 요건 한 칸 (예: 필수 9/15) */
export type BreakdownPart = {
  label: string;
  earned: number;
  required: number;
  met: boolean;
  /** 학점과 별개로 꼭 들어야 하는데 아직 안 들은 과목. 화면이 서버보다 먼저 배포되는 몇 분 동안은 없다 */
  missing?: string[];
};

/** 교과 학점을 채우는 묶음: 트랙, 교양, 자유선택 */
export type BreakdownRow = {
  kind: "track" | "liberal" | "free";
  name: string;
  earned: number;
  /** 이번 학기에 듣고 있는 학점 */
  in_progress: number;
  required: number;
  /**
   * 앞으로 더 들어야 할 학점. 합계가 차도 필수나 선택필수 분야가 모자라면 그만큼 남는다.
   * 화면이 서버보다 먼저 배포되는 몇 분 동안은 없어서, 그때는 합계로 센다.
   */
  left?: number;
  parts: BreakdownPart[];
};

export type RoadmapTerm = {
  /** "3-2"처럼 학년-학기 */
  label: string;
  planned: number;
  done: number;
  percent: number;
  state: "past" | "current" | "future";
};

export type HomeRoadmap =
  | {
      kind: "main";
      terms: RoadmapTerm[];
      /** 지금 학기까지 교과·비교과·교외에서 계획한 수와 마친 수 */
      lanes: { label: string; planned: number; done: number }[];
      /** 지금 학기까지 계획한 것의 수와 그중 마친 것의 수 */
      planned: number;
      done: number;
      rate: number | null;
    }
  | { kind: "explore"; combos: { track1: string; track2: string }[] };

export type HomeView = {
  student: StudentBrief;
  requirements: {
    /** left: 앞으로 더 들어야 할 학점 (BreakdownRow의 left와 같다) */
    credits: { earned: number; required: number; left?: number };
    /** saved: 담아 둔 비교과 프로그램을 마치면 받을 포인트 */
    points: { earned: number; required: number; saved: number };
    gpa: { value: number | null; required: number; met: boolean };
    /** 트랙 졸업 인증. 트랙이 아직 없으면 null */
    certs: {
      done: number;
      total: number;
      missing: number[];
      /** 졸업심사 서류를 낼 학기 (졸업하는 학기). current면 지금 다니는 학기다 */
      submit_term: { year: number; term: number; current: boolean };
      /** 트랙마다의 인증기준과, 로드맵에서 채울 것으로 보이는 항목 */
      tracks: CertTrack[];
    } | null;
  };
  breakdown: BreakdownRow[];
  roadmap: HomeRoadmap;
  /** 먼저 손봐야 할 것 하나. action이 있으면 그 화면으로 가는 버튼을 둔다 */
  alert: { title: string; body: string; action?: { label: string; href: string } } | null;
};

export type ProgramFilter = "open" | "closing" | "saved";

/** 비교과 프로그램 한 건 */
export type Program = {
  id: number;
  title: string;
  /** 스마트자기관리시스템의 프로그램 화면 */
  url: string;
  institution: string | null;
  points: number | null;
  apply_end: string | null;
  run_start: string | null;
  run_end: string | null;
  /** 지금 신청할 수 있는지 */
  open: boolean;
  /** 신청 마감까지 남은 날. 오늘 마감이면 0 */
  d_day: number | null;
  saved: boolean;
};

/** 비교과 프로그램 상세 */
export type ProgramDetail = Program & {
  topic: string | null;
  department: string | null;
  category: string | null;
  subcategory: string | null;
  place: string | null;
  /** 모집대상 (예: 전체 학생) */
  target: string | null;
  /** 학년·성별·학과에 제한이 있을 때만 그 글자가 들어 있다 */
  target_limits: string[];
  summary: string | null;
  hashtags: string[];
  /** 위쪽에 작게 보여줄 그림 */
  cover_url: string | null;
  /** 크게 볼 포스터 */
  poster_url: string | null;
};

/** 비교과 포인트. saved는 담아 둔 프로그램을 마치면 받을 포인트, saved_count는 그 프로그램 수 */
export type ProgramPoints = {
  earned: number;
  required: number;
  short: number;
  saved: number;
  saved_count: number;
};

export type ProgramDetailView = {
  points: ProgramPoints;
  program: ProgramDetail;
  /** 담으면 로드맵의 어느 학기에 들어가는지. 운영 일시를 모르면 null */
  roadmap_term: { year: number; term: number } | null;
};

export type ProgramsView = {
  points: ProgramPoints;
  items: Program[];
  updated_at: string | null;
};

export type NoticeCategory =
  | "all"
  | "stay"
  | "hansung"
  | "academic"
  | "extra"
  | "field"
  | "career"
  | "job"
  | "scholarship"
  | "startup"
  | "global"
  | "disease";

/** 학교 홈페이지 공지 한 건 */
export type NoticeItem = {
  id: number;
  title: string;
  category: string | null;
  author: string | null;
  /** YYYY-MM-DD */
  date: string;
  is_new: boolean;
  url: string;
};

export type NoticesView = {
  categories: { id: NoticeCategory; label: string }[];
  items: NoticeItem[];
};

/** 인증기준을 채울 것으로 보이는 로드맵 항목. state: 이수, 수강 중, 계획 */
export type CertMatch = {
  name: string;
  year: number;
  term: number;
  state: "done" | "current" | "planned";
};

/** 트랙 하나의 졸업 인증 기준 (2026 트랙가이드북의 트랙(전공) 역량 인증기준) */
export type CertTrack = {
  slot: number;
  unit_id: string;
  name: string;
  passed: boolean;
  /** 몇 개 이상 채워야 하는지. 기준 글에 적혀 있을 때만 있다 */
  min: number | null;
  options: { text: string; matches: CertMatch[] }[];
};
