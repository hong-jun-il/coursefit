import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { pageMeta, route } from "@/stories/page";
import { fixture, type Persona } from "@/stories/mockApi";
import type { TestView } from "@/types/onboarding";
import { OnboardingFlow } from "./OnboardingFlow";

/** /onboarding/flow?step=: 갈래마다의 온보딩 단계 */
const meta = {
  title: "페이지/온보딩/단계",
  component: OnboardingFlow,
  ...pageMeta,
} satisfies Meta<typeof OnboardingFlow>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 그 단계에 들어섰을 때의 상태로 단계 화면을 연다 */
const at = (student: Persona, step: string, api: Record<string, unknown> = {}) =>
  route("/onboarding/flow", {
    student,
    query: { step },
    api: { "GET /onboarding/state": fixture(student, `${step}: GET /onboarding/state`), ...api },
  });

export const 새내기_rules: Story = {
  name: "새내기 · 규칙 안내",
  parameters: at("freshman", "rules"),
};

export const 새내기_test: Story = {
  name: "새내기 · 흥미 탐색",
  parameters: at("freshman", "test"),
};

const test = fixture("freshman", "GET /onboarding/steps/test") as TestView;

export const 새내기_test_이어서: Story = {
  name: "새내기 · 흥미 탐색 이어서 하기",
  parameters: at("freshman", "test", {
    "GET /onboarding/steps/test": { ...test, result: { ...test.result, answered: 4 } },
  }),
};

export const 새내기_test_결과: Story = {
  name: "새내기 · 흥미 탐색 결과",
  parameters: at("freshman", "test", {
    "GET /onboarding/steps/test": fixture("freshman", "test-done: GET /onboarding/steps/test"),
  }),
};

export const 새내기_track1: Story = {
  name: "새내기 · 1트랙 후보",
  parameters: at("freshman", "track1"),
};

export const 새내기_direction: Story = {
  name: "새내기 · 2트랙 방향",
  parameters: at("freshman", "direction"),
};

export const 새내기_track2: Story = {
  name: "새내기 · 2트랙 후보",
  parameters: at("freshman", "track2"),
};

export const 새내기_career: Story = {
  name: "새내기 · 직군 고르기",
  parameters: at("freshman_career", "career"),
};

export const 새내기_job: Story = {
  name: "새내기 · 하는 일 고르기",
  parameters: at("freshman_career", "job"),
};

export const 새내기_career_track1: Story = {
  name: "새내기 · 하고 싶은 일로 찾은 1트랙",
  parameters: at("freshman_career", "track1"),
};

export const 새내기_career_track2: Story = {
  name: "새내기 · 하고 싶은 일로 찾은 2트랙",
  parameters: at("freshman_career", "track2"),
};

export const 일학년수료_analysis: Story = {
  name: "1학년 수료 · 이수내역 분석",
  parameters: at("first_year_done", "analysis"),
};

export const 일학년수료_track1: Story = {
  name: "1학년 수료 · 1트랙 추천",
  parameters: at("first_year_done", "track1"),
};

export const 일학년수료_track2: Story = {
  name: "1학년 수료 · 2트랙 추천",
  parameters: at("first_year_done", "track2"),
};

export const 일학년수료_draft: Story = {
  name: "1학년 수료 · 로드맵 초안",
  parameters: at("first_year_done", "draft"),
};

export const 트랙확정_summary: Story = {
  name: "트랙 확정 · 불러오기 완료",
  parameters: at("onboarding_confirmed", "summary"),
};

export const 트랙확정_draft: Story = {
  name: "트랙 확정 · 추천 로드맵",
  parameters: at("onboarding_confirmed", "draft"),
};
