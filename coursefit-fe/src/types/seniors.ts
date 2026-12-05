import type { Lane } from "@/components/ui/Fold";

/** 선배 로드맵의 머리말: 누구인지, 배지, 진로 한두 줄, 트랙. 학번은 오지 않는다. */
export type SeniorCard = {
  id: number;
  /** "21학번" */
  cohort: string;
  /** "21학번 선배" */
  who: string;
  badge: "취업" | "대학원" | "기타" | null;
  /** 회사 이름을 공개했는지 ("기업 공개" 배지) */
  company_shown: boolean;
  /** 진로 한두 줄 (예: ["모아페이", "앱 개발자"]). 공개하지 않았으면 비어 있다 */
  lines: string[];
  /** 1트랙, 2트랙 이름 */
  tracks: string[];
};

export type RankChange = { kind: "new" } | { kind: "up" | "down" | "same"; by: number };

export type RankingItem = SeniorCard & {
  rank: number;
  /** 이번 주 저장 수 */
  saves: number;
  change: RankChange;
  /** 내 조합과 같은지 */
  mine: boolean;
  activities: { items: { lane: Lane; name: string }[]; more: number };
  /** 선배의 과목 중 내 로드맵에도 있는 비율(%) */
  similarity: number;
};

export type RankingScope = "all" | "division" | "combo";

export type RankingView = {
  week: { month: number; week: number };
  scope: RankingScope;
  items: RankingItem[];
  me: { public: boolean; combo_rank: number | null };
};

export type SavedItem = SeniorCard & { missing: number; saved_at: string };

export type SavedView = { items: SavedItem[] };

export type SeniorItem = {
  index: number;
  lane: Lane;
  name: string;
  tag: string;
  credits: number | null;
  /** 선배가 성적을 공개했을 때만 있다 */
  grade: string | null;
  /** 내 로드맵에도 있는지 */
  have: boolean;
  /** 내 로드맵에 담을 수 있는지 (교양처럼 편성표에 없는 과목은 못 담는다) */
  takeable: boolean;
};

export type SeniorTerm = {
  year: number;
  term: number;
  /** 지금 내 학기인지 */
  current: boolean;
  courses: number;
  activities: number;
  missing: number;
  items: SeniorItem[];
};

export type Marks = { saved: boolean; saved_count: number; liked: boolean; liked_count: number };

export type SeniorDetail = SeniorCard &
  Marks & {
    /** 내 로드맵인지 (저장·좋아요·담기를 두지 않는다) */
    mine: boolean;
    terms: SeniorTerm[];
    missing: number;
    similarity: number;
  };

/** 담은 것을 되돌릴 값: 비교과 담기면 program_id, 아니면 계획에서 뺄 학기와 순번 */
export type TakeUndo =
  { program_id: number } | { year: number; term: number; index: number; name: string };

export type TakeResult = { year: number; term: number; undo: TakeUndo };

export type Outcome = "재학 중" | "취업" | "진학" | "기타";

export type Career = {
  company: string | null;
  role: string | null;
  industry: string | null;
  school: string | null;
  major: string | null;
  note: string | null;
};

export type ShareShow = { outcome: boolean; company: boolean; role: boolean; grades: boolean };

export type ShareSettings = {
  public: boolean;
  outcome: Outcome;
  career: Career;
  show: ShareShow;
};

export type ShareSettingsView = ShareSettings & {
  /** 미리보기를 그릴 값 */
  cohort: number;
  year: number;
  term: number;
  tracks: string[];
};
