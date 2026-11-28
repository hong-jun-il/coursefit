/** 백엔드(coursefit-be) 응답 형태. app/api/views.py, app/rules/*.py와 맞춰 둔다. */

export type StepId =
  "summary" | "interest" | "test" | "rules" | "analysis" | "track1" | "track2" | "picks" | "draft";

export type Branch = "confirmed" | "freshman" | "first_year_done" | "undeclared" | "dept_major";

export type FlowState = {
  branch: Branch;
  steps: { id: StepId; done: boolean }[];
  current: StepId | null;
  completed: boolean;
};

export type Restriction = "quota30" | "cs_condition" | null;

export type Unit = {
  id: string;
  name: string;
  type: string;
  division: string | null;
  college: string;
  restriction: Restriction;
  change_2027: string | null;
};

export type StudentBrief = {
  id: string;
  name: string;
  cohort: number;
  day_night: string;
  admission_unit: { id: string; name: string; kind: string };
  year: number;
  term: number;
  program: {
    type: string;
    label: string;
    summary: string;
    status: "confirmed" | "planned" | "none";
    track1: Unit | null;
    track2: Unit | null;
  };
};

export type MockStudent = {
  id: string;
  name: string;
  label: string;
  admission_unit: string;
  day_night: string;
};

export type Line = {
  earned: number;
  in_progress: number;
  required: number | null;
  short: number;
  met: boolean;
};

export type TrackCheck = {
  slot: number;
  role: string;
  unit_id: string;
  name: string;
  basic: Line;
  basic_shared: boolean;
  required: Line;
  elective: Line;
  subtotal: Line;
  need: number;
};

export type GraduationCheck = {
  program: { type: string; label: string; status: string };
  total: Line;
  tracks: TrackCheck[];
  liberal: {
    basic: Line;
    selective: Line;
    areas: { earned: number; required: number; names: string[]; met: boolean };
    total: Line;
    rule_label: string;
  } | null;
  points: { earned: number; required: number; short: number; met: boolean };
  gpa: { value: number | null; required: number; met: boolean };
  remaining_credits: number;
  notes: string[];
};

export type Counts = {
  courses: number;
  credits: number;
  in_progress_courses: number;
  in_progress_credits: number;
};

export type SummaryView = { counts: Counts; student: StudentBrief; check: GraduationCheck };

export type AnalysisView = {
  counts: Counts;
  evidence: { name: string; tag: string; value: string | null }[];
  admission_unit: string;
  condition_note: string | null;
};

export type RulesView = {
  admission_unit: { name: string; kind: "track_division" | "undeclared" | "department" | "major" };
  first_track_count: number;
  own_unit: Unit | null;
  way: "test" | "browse" | null;
  single: boolean | null;
};

export type InterestView = {
  fields: { id: string; label: string; sub: string }[];
  selected: string[];
  unknown: boolean;
};

export type InterestType = { code: string; label: string; desc: string; score: number };

export type TestView = {
  questions: { no: number; text: string; type: string }[];
  choices: { value: number; label: string }[];
  answers: Record<string, number>;
  result: {
    answered: number;
    total: number;
    top: InterestType[];
    needs_choice: boolean;
    fixed: InterestType[];
    candidates: InterestType[];
    choose_count: number;
  };
  note: string;
};

export type TrackCard = Unit & { score: number; reasons: string[]; careers: string[] };

export type Track1View = {
  mode: "test" | "grades" | "browse";
  types: InterestType[];
  scope: string;
  candidates: TrackCard[];
  rest: TrackCard[];
  selected: string | null;
  day_night_note: string | null;
  interest_note: string;
};

export type LinkedUnit = Unit & { rank: number | null; career: string | null };
export type LinkKind = "deepen" | "widen" | "mix";

export type Track2View = {
  track1: Unit;
  groups: Record<LinkKind, LinkedUnit[]>;
  verified: boolean;
  all: Unit[];
  selected: string[];
  max: number;
  day_night_note: string | null;
  source: string;
};

export type OutlineYear = {
  year: number;
  items: { slot: number; name: string; semester: number | null; category: string }[];
};

export type PicksView = {
  combos: {
    label: string;
    track1: Unit;
    track2: Unit;
    career: string | null;
    outline: OutlineYear[];
  }[];
};

export type PlanItem = {
  lane: "교과" | "비교과";
  code: string | null;
  name: string;
  credits: number;
  points?: number;
  reason: string;
  offered: string | null;
};

export type DraftView = {
  plan: {
    program: { type: string; track1: string | null; track2: string | null };
    terms: { label: string; credits: number; points: number; extra: boolean; items: PlanItem[] }[];
    graduation: { year: number; month: number; delayed: boolean };
    remaining_credits: number;
    warnings: string[];
    assumption: string;
  };
  basis: string[];
  check: GraduationCheck;
};

export type StepBody = {
  way?: "test" | "browse";
  single?: boolean;
  fields?: string[];
  unknown?: boolean;
  unit_id?: string;
  unit_ids?: string[];
};

/** 단계 화면 컴포넌트가 공통으로 받는 값 */
export type StepProps = {
  /** 0~1 진행 정도 */
  progress: number;
  /** 첫 단계면 없다 */
  onBack?: () => void;
  /** 단계를 마친 뒤 서버가 돌려준 새 상태를 넘긴다 */
  onDone: (state: FlowState) => void;
};
