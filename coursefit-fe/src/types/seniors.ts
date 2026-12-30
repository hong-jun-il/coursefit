import type { Lane } from "@/components/ui/Fold";
import type { RoadmapBrief } from "@/types/roadmap";

/** 선배 로드맵의 머리말. 학번 전체는 오지 않고, 선배가 켠 것만 온다. */
export type SeniorCard = {
  id: number;
  /** "21학번" */
  cohort: string;
  result: SeniorResult | null;
  /** 하는 일: 직무, 전공, "3학년 2학기" 같은 것 */
  job: string | null;
  /** 있는 곳: 회사나 학교 */
  place: string | null;
  /** 공개용 링크. 서버가 http(s) 주소만 남긴다 */
  links: string[];
  /** 1트랙, 2트랙 이름 */
  tracks: string[];
  /** 후배에게 한마디: 조언 한 줄. 한마디를 적기 전에 공개한 선배는 없다 */
  word: string | null;
  /** 추천 과목·활동의 이름 (3개까지) */
  picks: string[];
};

export type SeniorResult = "취업" | "대학원" | "재학 중" | "기타";

export type RankingItem = SeniorCard & {
  rank: number;
  /** 지금까지 저장된 수 */
  saves: number;
  /** 내가 저장했는지 */
  saved: boolean;
  /** 내 로드맵인지. 저장할 수 없다 */
  own: boolean;
  /** 내 조합과 같은지 */
  mine: boolean;
  /** 공개한 날 (2026-12-09) */
  published_at: string;
  activities: { items: { lane: Lane; name: string }[]; more: number };
};

export type RankingScope = "all" | "division" | "combo";

/** 랭킹의 정렬: 많이 저장한 순, 최근에 공개한 순 */
export type RankingSort = "saves" | "recent";

export type RankingView = {
  scope: RankingScope;
  /** 저장 수로 순위를 매겼는지. 최신순이거나 아무도 저장하지 않았으면 최근 공개한 순으로 온다 */
  ranked: boolean;
  items: RankingItem[];
  /** 이어서 받을 자리. 더 없으면 null */
  next: number | null;
};

/** 이번 학기 비교에서 견줄 선배: 같은 조합, 또는 같은 1트랙 */
export type SeniorGroup = "combo" | "track1";

export type ThisTermItem = {
  lane: Lane;
  name: string;
  /** 이 학기를 보낸 선배 중 몇 명이 했는지 */
  count: number;
  have: boolean;
  takeable: boolean;
  /** 담을 때 쓸 로드맵 번호와 항목 순번 */
  source: { id: number; index: number };
};

export type ThisTermView = {
  group: SeniorGroup;
  tracks: string[];
  count: number;
  track1_count: number;
  /** 취업·진학 결과를 공개한 선배 수 */
  answered: number;
  /** 고를 수 있는 학기 네 개 */
  terms: { year: number; term: number }[];
  year: number;
  term: number;
  /** 이 학기를 보낸 선배 수 */
  reached: number;
  courses: ThisTermItem[];
  activities: ThisTermItem[];
};

/** 취업현황에서 볼 선배: 같은 조합, 또는 같은 트랙 */
export type CareersGroup = "combo" | "track1" | "track2";

export type CareersView = {
  group: CareersGroup;
  /** 내 1트랙, 2트랙 이름 */
  tracks: string[];
  /** 공개된 로드맵 수 */
  count: number;
  /** 졸업 후 진로를 알려 준 선배 수 */
  answered: number;
  results: { label: string; percent: number }[];
  jobs: { label: string; percent: number }[];
  companies: { name: string; count: number }[];
  /** 취업한 선배 중 회사 이름을 공개한 사람과 하지 않은 사람의 수 */
  company_shown: number;
  company_hidden: number;
};

export type SavedItem = SeniorCard & { takeable: number; saved_at: string };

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
  /** 내게 없는 항목 수 (담을 수 없는 교양까지) */
  missing: number;
  /** 담을 거리: 없는 것 중 담을 수 있는 항목 수 */
  takeable: number;
  items: SeniorItem[];
};

export type Marks = { saved: boolean; saved_count: number };

export type SeniorDetail = SeniorCard &
  Marks & {
    /** 내 로드맵인지 (저장·담기를 두지 않는다) */
    mine: boolean;
    /** 이 선배에게 채팅을 걸 수 있는지. 선배가 "후배 채팅 받기"를 켰을 때만 된다 */
    chat: boolean;
    /** 지금 내 학년·학기 */
    me: { year: number; term: number };
    terms: SeniorTerm[];
    takeable: number;
  };

/** 담은 것을 되돌릴 값: 비교과 담기면 program_id, 아니면 계획에서 뺄 학기와 순번 */
export type TakeUndo =
  { program_id: number } | { year: number; term: number; index: number; name: string };

export type TakeResult = { year: number; term: number; undo: TakeUndo };

export type Outcome = "재학 중" | "취업" | "진학" | "기타";

/** 추천으로 고른 과목·활동. 선배가 그것을 한 학기와 함께 둔다 */
export type Recommend = { lane: Lane; name: string; year: number; term: number };

export type Career = {
  company: string | null;
  role: string | null;
  links: string[];
  school: string | null;
  major: string | null;
  note: string | null;
  /** 후배에게 한마디: 조언 한 줄과 추천 과목·활동 */
  word: string | null;
  picks: Recommend[];
};

export type ShareSettings = {
  public: boolean;
  outcome: Outcome;
  career: Career;
  /** 더 보여줄 것: 과목별 성적(grades), 후배 채팅 받기(chat) */
  show: { grades: boolean; chat: boolean };
};

export type ShareSettingsView = ShareSettings & {
  /** 공개할 수 있는 내 로드맵. 공개되는 것은 늘 대표 로드맵이다 */
  roadmaps: RoadmapBrief[];
  /** 미리보기를 그릴 값 */
  cohort: number;
  year: number;
  term: number;
  tracks: string[];
  /** 추천으로 고를 수 있는 것: 지금 학기까지 한 과목과 활동, 최근 학기부터 */
  candidates: Recommend[];
};
