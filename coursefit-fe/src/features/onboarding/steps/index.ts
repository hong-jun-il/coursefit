import type { ComponentType } from "react";
import type { StepId, StepProps } from "@/types/onboarding";
import { AnalysisStep } from "./AnalysisStep";
import { BrowseStep } from "./BrowseStep";
import { CareerStep } from "./CareerStep";
import { CombosStep } from "./CombosStep";
import { DirectionStep } from "./DirectionStep";
import { DraftStep } from "./DraftStep";
import { JobStep } from "./JobStep";
import { RulesStep } from "./RulesStep";
import { SummaryStep } from "./SummaryStep";
import { TestStep } from "./TestStep";
import { Track1Step } from "./Track1Step";
import { Track2Step } from "./Track2Step";

/** 단계 id → 화면. 백엔드가 정한 단계 순서대로 이 표에서 꺼내 그린다. */
export const STEP_SCREENS: Record<StepId, ComponentType<StepProps>> = {
  summary: SummaryStep,
  test: TestStep,
  rules: RulesStep,
  career: CareerStep,
  job: JobStep,
  analysis: AnalysisStep,
  track1: Track1Step,
  direction: DirectionStep,
  track2: Track2Step,
  browse: BrowseStep,
  combos: CombosStep,
  draft: DraftStep,
};
