import type { LinkedUnit, Unit } from "./onboarding";

export type TrackCourse = { name: string; category: "basic" | "required" | "elective" };

/** 트랙 상세 (GET /tracks/{id}). 자료가 없는 것은 비어 있다. */
export type TrackDetail = Unit & {
  /** 트랙가이드북의 교육목표 */
  goals: string[];
  careers: string[];
  /** 학년마다 [1학기 과목, 2학기 과목] */
  years: { year: number; terms: [TrackCourse[], TrackCourse[]] }[];
  /** min: 몇 개를 채워야 하는지. 가이드북에 적혀 있지 않으면 null */
  certification: { min: number | null; options: string[] };
  pairs: LinkedUnit[];
};
