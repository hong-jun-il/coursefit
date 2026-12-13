import type { GraduationCheck, StudentBrief, Unit } from "./onboarding";

/** 학기 안의 한 줄: 들은 과목, 계획한 것, 담아 둔 비교과, 지난 학기에 했다고 적은 활동 */
export type RoadmapItem = {
  kind: "course" | "plan" | "program" | "record";
  name: string;
  /** 1트랙, 2트랙, 전공(트랙이 하나일 때), 교양, 비교과 등 */
  tag: string;
  /** 전공 과목의 구분. 과목 이름 옆에 색 태그로 보인다. 전공이 아니면 null */
  major?: "전기" | "전필" | "전선" | null;
  credits: number | null;
  points?: number | null;
  grade: string | null;
  /** 이미 학점을 받은 과목을 다시 듣는 중이다. 새로 느는 학점이 없어 credits가 0이다 */
  retake?: boolean;
  removable: boolean;
  /** 학교가 반을 배정하는 과목 */
  assigned?: boolean;
  plan_index?: number;
  program_id?: number;
  /** 지난 활동 목록에서의 순번 (record) */
  record_index?: number;
};

/** 담기 시트의 과목 한 줄. state: 담을 수 있음, 이 학기에 담음, 이미 들음, 다른 학기에 담음 */
export type CourseOption = {
  code: string | null;
  name: string;
  credits: number;
  /** 2트랙 · 전기, 웹공학트랙 · 전선, 트랙이 하나면 전필 등 */
  tag: string;
  /** 꼬리표 끝의 전공 구분. 이 글자에만 색을 입힌다 */
  major?: "전기" | "전필" | "전선" | null;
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
  roadmap_id?: number;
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
  /** 직접 추가한 학기이고 비어 있어서 지울 수 있다 */
  deletable: boolean;
};

/** 내 로드맵 목록의 한 줄 */
export type RoadmapBrief = {
  id: number;
  name: string;
  /** 대표 로드맵인지 */
  main: boolean;
  tracks: string[];
  /** 이 계획대로면 졸업하는 학기 */
  graduates: { year: number; term: number };
};

export type MainRoadmap = {
  kind: "main";
  /** 이 로드맵의 트랙에 맞춘 학생 */
  student: StudentBrief;
  id: number;
  name: string;
  main: boolean;
  /** 내 로드맵 전부와 만들 수 있는 수 */
  roadmaps: RoadmapBrief[];
  limit: number;
  /** 새로 만들 때 채워 둘 이름 */
  next_name: string;
  /** 내 로드맵을 후배에게 공개하고 있는지 */
  shared: boolean;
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
  /** 학사모 버튼: 이 로드맵의 계획대로면 졸업요건이 얼마나 채워지는지 */
  requirements: DockGroup[];
};

/** 졸업요건 막대 한 줄. done은 들은 것, planned는 계획 몫이다. plain이면 이름표 없이 글자로 쓴다 */
export type DockRow = {
  label: string;
  kind: "전기" | "전필" | "전선" | "교양" | "plain";
  done: number;
  planned: number;
  required: number;
  unit?: string;
};

/** 막대 묶음. title이 없으면 제목 없이 줄만 둔다 (자유선택, 비교과) */
export type DockGroup = { title: string | null; rows: DockRow[] };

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

/** 트랙 바꿔보기의 고르는 칸에 들어가는 소속 학부의 트랙 */
export type TrackOption = {
  id: string;
  name: string;
  /** 이 트랙을 1트랙으로, 2트랙으로 골랐을 때 들은 과목 중 그대로 인정되는 수 */
  recognized: { "1": number; "2": number };
};

export type TrackChangeOptions = {
  type: string;
  track1: Unit | null;
  track2: Unit | null;
  /** 소속 학부 이름 */
  division: string;
  options: TrackOption[];
};

/** 2트랙으로 바꿔 볼 수 있는 다른 학부의 트랙 */
export type OtherTrack = {
  id: string;
  name: string;
  /** 진로 분야 한 줄 */
  summary: string | null;
  /** 내 과정(주간·야간)의 반대쪽에만 열려서 2트랙으로만 고를 수 있는 트랙 */
  cross_only: boolean;
  recognized: number;
};

export type OtherTracks = {
  day_night: string;
  groups: { division: string; units: OtherTrack[] }[];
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
