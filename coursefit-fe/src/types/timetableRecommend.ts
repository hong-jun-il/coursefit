import type { LectureTime } from "./timetable";

/** 추천 옵션 화면에 필요한 것 (시안 5g) */
export type RecommendOptions = {
  term: string;
  /** "2026년 2학기" */
  label: string;
  /** 그 학기가 학생의 몇 학년 몇 학기인지. 입학 전 학기면 null */
  year: number | null;
  semester: number | null;
  /** max는 그 학기에 들을 수 있는 최대 학점. base(18)보다 크면 직전 학기 성적으로 더 들을 수 있는 학기다 */
  cap: { max: number; base: number };
  /** 로드맵에서 그 학기에 놓인 과목 가운데 강의가 열린 것. 꼭 넣을 과목으로 고른다 */
  courses: { code: string; name: string; credits: number | null; tag: string | null }[];
};

/** 빼고 싶은 시간. start와 end는 0시부터 센 분이다 */
export type BlockedTime = { day: number; start: number; end: number };

export type RecommendBody = {
  term: string;
  cap: number;
  /** 꼭 넣을 과목의 과목코드 */
  must: string[];
  /** 남은 학점을 추천 과목으로 채울지 */
  fill: boolean;
  blocked: BlockedTime[];
  /** 시간이 정해지지 않은 온라인 강의도 넣을지 */
  online: boolean;
};

export type RecommendedSection = {
  id: number;
  code: string;
  section: string;
  name: string;
  professor: string;
  times: LectureTime[];
  method: string;
  credits: number;
};

/** 추천받은 시간표 하나 */
export type Recommended = { sections: RecommendedSection[]; credits: number };

/** 순위대로 놓은 시간표들. 조건에 맞는 것이 없으면 비어 있다 */
export type RecommendResult = { term: string; label: string; results: Recommended[] };
