import type { StudentBrief } from "./onboarding";

/** 묶음 안의 세부 요건 한 칸 (예: 필수 9/15) */
export type BreakdownPart = { label: string; earned: number; required: number; met: boolean };

/** 교과 학점을 채우는 묶음: 트랙, 교양, 자유선택 */
export type BreakdownRow = {
  kind: "track" | "liberal" | "free";
  name: string;
  earned: number;
  /** 이번 학기에 듣고 있는 학점 */
  in_progress: number;
  required: number;
  parts: BreakdownPart[];
};

export type RoadmapTerm = {
  /** "3-2"처럼 학년-학기 */
  label: string;
  planned: number;
  done: number;
  percent: number;
  state: "past" | "current" | "future";
};

export type HomeRoadmap =
  | {
      kind: "main";
      terms: RoadmapTerm[];
      /** 지금 학기까지 계획한 과목 수와 그중 마친 과목 수 */
      planned: number;
      done: number;
      rate: number | null;
    }
  | { kind: "explore"; combos: { track1: string; track2: string }[] };

export type HomeView = {
  student: StudentBrief;
  requirements: {
    credits: { earned: number; required: number };
    points: { earned: number; required: number };
    gpa: { value: number | null; required: number; met: boolean };
    /** 트랙 졸업 인증. 트랙이 아직 없으면 null */
    certs: { done: number; total: number; missing: number[] } | null;
  };
  breakdown: BreakdownRow[];
  roadmap: HomeRoadmap;
  alert: { title: string; body: string } | null;
};
