import type { GraduationCheck, StudentBrief, Unit } from "./onboarding";

/** 학기 안의 한 줄: 들은 과목, 계획한 과목, 담아 둔 비교과 */
export type RoadmapItem = {
  kind: "course" | "plan" | "program";
  name: string;
  /** 전공기초, 교양, 1트랙, 비교과 등 */
  tag: string;
  credits: number | null;
  points?: number | null;
  grade: string | null;
  removable: boolean;
  /** 학교가 반을 배정하는 과목 */
  assigned?: boolean;
  plan_index?: number;
  program_id?: number;
};

export type RoadmapTerm = {
  year: number;
  term: number;
  state: "done" | "current" | "planned";
  credits: number;
  /** 지난 학기의 학기 평점 */
  gpa: number | null;
  max_credits: number;
  items: RoadmapItem[];
};

export type MainRoadmap = {
  kind: "main";
  student: StudentBrief;
  summary: {
    gpa: number | null;
    gpa_max: number;
    earned: number;
    in_progress: number;
    planned: number;
    required: number;
    remaining: number;
  };
  years: { year: number; terms: RoadmapTerm[] }[];
};

export type ExploreSection = {
  title: string;
  /** 모든 조합에서 같은 내용인지 */
  shared: boolean;
  items: string[];
  note: string | null;
};

export type ExploreCombo = {
  label: string;
  letter: string;
  track1: string;
  track2: string | null;
  sections: ExploreSection[];
};

export type ExploreRoadmap = { kind: "explore"; student: StudentBrief; combos: ExploreCombo[] };

export type RoadmapView = MainRoadmap | ExploreRoadmap;

export type TrackCandidate = { id: string; name: string; recognized: number };

export type TrackChangeOptions = {
  type: string;
  track1: Unit | null;
  track2: Unit | null;
  candidates: { "1": TrackCandidate[]; "2": TrackCandidate[] };
};

export type ChangedCourse = {
  code: string | null;
  name: string;
  credits: number;
  taken_year: number;
  taken_term: number;
  from: string;
  to: string;
  /** 다른 트랙으로 옮기면 인정되는 경우 그 트랙 번호와 구분 */
  movable_to: number | null;
  movable_category: string | null;
};

export type KeptCourse = {
  code: string | null;
  name: string;
  credits: number;
  taken_year: number;
  taken_term: number;
  category: string;
};

export type SimulateResult = {
  before: GraduationCheck;
  after: GraduationCheck;
  changes: ChangedCourse[];
  unchanged: KeptCourse[];
  changed_slots: number[];
};
