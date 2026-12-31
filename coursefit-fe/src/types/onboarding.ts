/** 백엔드(coursefit-be) 응답 형태. app/api/views.py, app/rules/*.py와 맞춰 둔다. */

/** 데모로 둘러보기: 1학년을 마친 학생(트랙 고르기) 또는 3학년 재학생(로드맵·졸업요건) */
export type DemoPersona =
  | "first"
  | "third"
  | "freshman_social"
  | "freshman_open"
  | "freshman_major"
  | "first_design"
  | "third_social";

export type StepId =
  | "summary"
  | "test"
  | "rules"
  | "career"
  | "job"
  | "analysis"
  | "track1"
  | "direction"
  | "track2"
  | "browse"
  | "combos"
  | "draft";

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
    /** 학점 구성만 짧게 (예: 39 + 39) */
    short: string;
    status: "confirmed" | "planned" | "none";
    track1: Unit | null;
    track2: Unit | null;
  };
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
  } | null;
  points: { earned: number; required: number; short: number; met: boolean };
  gpa: { value: number | null; required: number; met: boolean };
  remaining_credits: number;
};

export type Counts = {
  courses: number;
  credits: number;
  in_progress_courses: number;
  in_progress_credits: number;
};

export type SummaryView = { counts: Counts; student: StudentBrief; check: GraduationCheck };

/** 들은 과목. tag는 트랙 추천에 쓰는 전공 과목에만 있다 (전공기초·전공필수·전공선택) */
export type TakenCourse = {
  name: string;
  credits: number;
  tag: string | null;
  grade: string | null;
  state: "done" | "in_progress";
};

export type AnalysisView = {
  counts: Counts;
  /** student와 terms는 데스크톱에서 보여준다 (백엔드가 나중에 배포되는 몇 분 동안은 없다) */
  student?: StudentBrief;
  /** 들은 과목을 학기별로 묶은 것 */
  terms?: { year: number; term: number; credits: number; courses: TakenCourse[] }[];
  evidence: { name: string; tag: string; value: string | null }[];
  admission_unit: string;
};

export type RulesView = {
  admission_unit: { name: string; kind: "track_division" | "undeclared" | "department" | "major" };
  first_track_count: number;
  own_unit: Unit | null;
  way: "career" | "test" | "browse" | null;
  single: boolean | null;
};

/** 하고 싶은 일의 직군 */
export type CareerView = {
  fields: { id: string; label: string; sub: string }[];
  selected: string | null;
  unknown: boolean;
};

/** 고른 직군에서 하는 일 */
export type JobView = {
  field: string;
  jobs: { id: string; label: string; sub: string }[];
  selected: string | null;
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
};

export type TrackCard = Unit & { score: number; reasons: string[]; careers: string[] };

export type Track1View = {
  /** career: 하고 싶은 일로 찾은 트랙 (1f-3) */
  mode: "test" | "grades" | "career";
  types: InterestType[];
  /** career일 때 고른 일의 이름 */
  job?: string;
  scope: string;
  candidates: TrackCard[];
  rest: TrackCard[];
  /** career일 때 2트랙으로만 들을 수 있는 트랙 */
  others?: TrackCard[];
  selected: string | null;
  day_night_note: string | null;
};

export type LinkedUnit = Unit & { rank: number | null; career: string | null };
export type LinkKind = "deepen" | "widen" | "mix";

export type DirectionView = {
  track1: Unit;
  options: { id: LinkKind; label: string; desc: string; examples: string[] }[];
  selected: LinkKind | null;
};

export type Track2View = {
  track1: Unit;
  groups: Record<LinkKind, LinkedUnit[]>;
  verified: boolean;
  all: Unit[];
  /** 하고 싶은 일로 찾은 학생의 후보. 다른 학생은 null */
  career: LinkedUnit[] | null;
  /** list: 고른 방향의 후보를 담는 목록(5a-5). tabs: 방향을 탭으로 바꿔 보며 하나를 고른다(5b-3). */
  mode: "list" | "tabs";
  direction: LinkKind | null;
  selected: string[];
  max: number;
  day_night_note: string | null;
};

export type BrowseView = {
  admission_unit: string;
  whole_school: boolean;
  candidates: TrackCard[];
  selected: string[];
  max: number;
  day_night_note: string | null;
};

export type CombosView = {
  combos: {
    label: string;
    track1: Unit;
    track2: LinkedUnit | null;
    recommended: boolean;
    options: LinkedUnit[];
  }[];
  all: Unit[];
};

export type PlanItem = {
  lane: "교과" | "비교과";
  code: string | null;
  name: string;
  credits: number;
  points?: number;
  /** 학교가 반을 배정해 일괄 수강신청하는 과목 (신입생의 교양필수) */
  assigned?: boolean;
};

export type DraftView = {
  plan: {
    program: { type: string; track1: string | null; track2: string | null };
    terms: { label: string; credits: number; points: number; extra: boolean; items: PlanItem[] }[];
    /**
     * delayed: 이 초안대로는 그때 졸업할 수 없다. unplaced_credits: 4학년 2학기까지 넣지 못한 학점.
     * met: 이 초안대로 들으면 학점 요건이 모두 찬다 (백엔드가 나중에 배포되는 몇 분 동안은 없다)
     */
    graduation: {
      year: number;
      month: number;
      delayed: boolean;
      unplaced_credits: number;
      met?: boolean;
    };
    remaining_credits: number;
    warnings: string[];
  };
  check: GraduationCheck;
  /** 학년별 요약 (1학년 수료 갈래에서만) */
  yearly:
    | {
        year: number;
        tag: string;
        /**
         * 학기마다 보여줄 전공 과목 (기초·필수 먼저). majors는 courses와 같은 순서의 이수 구분이다
         * (백엔드가 나중에 배포되는 몇 분 동안은 없다)
         */
        terms: { term: number; courses: string[]; majors?: ("전기" | "전필" | "전선")[] }[];
        note: string | null;
      }[]
    | null;
};

export type StepBody = {
  way?: "career" | "test" | "browse";
  single?: boolean;
  field?: string;
  unknown?: boolean;
  job?: string;
  unit_id?: string;
  unit_ids?: string[];
  direction?: LinkKind;
  combos?: { track1: string; track2: string }[];
};

/** 단계 화면 컴포넌트가 공통으로 받는 값 */
export type StepProps = {
  /** 단계를 마친 뒤 서버가 돌려준 새 상태를 넘긴다 */
  onDone: (state: FlowState) => void;
};
