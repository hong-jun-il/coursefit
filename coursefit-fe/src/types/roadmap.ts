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

/** 담기 시트의 과목 한 줄. state: 담을 수 있음, 이 학기에 담음, 이미 들음, 다른 학기에 담음 */
export type CourseOption = {
  code: string | null;
  name: string;
  credits: number;
  /** 1트랙 전공필수, 웹공학트랙 전공선택 등 */
  tag: string;
  unit_id: string;
  state: "open" | "added" | "taken" | "elsewhere";
  plan_index?: number;
  planned_term?: { year: number; term: number };
};

export type CourseOptions = {
  /** 졸업요건에 부족한 과목. label은 "전공필수 9학점 남음" 같은 말 */
  lacking: { label: string; items: CourseOption[] } | null;
  /** 편성표에서 이 학기에 놓인 과목 */
  offered: CourseOption[];
  /** 검색어가 있을 때의 결과. 없으면 null */
  results: CourseOption[] | null;
};

/** 이름으로 담는 것(자격증, 비교과)의 검색 결과 한 줄 */
export type NamedOption = {
  name: string;
  label: string | null;
  state: "open" | "added";
  program_id?: number;
};

export type NamedOptions = { results: NamedOption[] };

export type AddLane = "교과" | "비교과" | "자격증" | "교외";

export type AddItemBody = {
  year: number;
  term: number;
  lane: AddLane;
  name: string;
  code?: string | null;
  unit_id?: string;
  activity?: string;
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
