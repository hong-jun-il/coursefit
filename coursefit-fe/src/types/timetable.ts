/** 수업 한 번: 요일(0이 월요일), 시작과 끝(0시부터 센 분), 강의실 */
export type LectureTime = { day: number; start: number; end: number; place: string };

/** 내 시간표에 담은 분반 */
export type TimetableSection = {
  id: number;
  code: string;
  section: string;
  name: string;
  professor: string;
  /** 비어 있으면 시간이 없는 강의다 (온라인, 현장실습 등) */
  times: LectureTime[];
  /** 대면수업 | BL | 온라인100% */
  method: string;
  /** 담은 뒤에 폐강됐는지 */
  closed: boolean;
  credits: number | null;
};

export type TimetableView = {
  /** "2026-2" */
  term: string;
  /** "2026년 2학기" */
  label: string;
  /** 강의시간표가 있는 학기, 최근 학기부터 */
  terms: { term: string; label: string }[];
  sections: TimetableSection[];
  credits: number;
};

/** 로드맵에서 불러온 결과: 담은 과목 수와, 담지 못한 과목의 이름 */
export type ImportResult = TimetableView & { added: number; missed: string[] };

/** 겹치는 내 강의와 그 요일 */
export type Clash = { name: string; day: number };

export type FoundSection = {
  id: number;
  section: string;
  professor: string;
  times: LectureTime[];
  method: string;
  /** 내 과정과 주야가 다른 분반이면 그 분반의 과정. 표시만 하고, 담기 전에 한 번 묻는다 */
  cross: "야간" | "주간" | null;
  /** 이 분반을 시간표에 담은 사람 수 */
  picked: number;
  clash: Clash | null;
  /** 내 시간표에 담은 분반인지 */
  taken: boolean;
};

/** 강의 찾기의 과목 한 줄. 분반은 펼쳐서 고른다 */
export type FoundCourse = {
  code: string;
  name: string;
  /** 0은 전학년 */
  grade: number;
  /** 전필 | 전선 | 전기 | 교필 | … */
  category: string;
  credits: number;
  sections: FoundSection[];
  /** 담은 분반의 이름. 안 담았으면 null */
  taken: string | null;
  /** 고를 수 있는 분반이 모두 겹칠 때 */
  clash: Clash | null;
};

export type LectureFilters = {
  /**
   * 고를 수 있는 트랙: 로드맵에 담은 과목, 내 트랙, 그리고 그 학기에 강의가 열린 모든 트랙·전공.
   * group은 묶음의 이름이다 (교양, 단과대, 그 밖의 전공). 맨 위의 내 것들은 null이다
   */
  tracks: { id: string; name: string; tag: string | null; group: string | null }[];
  groups: string[];
};

export type LecturesView = {
  term: string;
  total: number;
  /** 다음에 받을 자리. 끝이면 null */
  next: number | null;
  courses: FoundCourse[];
  filters: LectureFilters;
};

export type LectureQuery = { q: string; track: string | null; grades: number[]; groups: string[] };
