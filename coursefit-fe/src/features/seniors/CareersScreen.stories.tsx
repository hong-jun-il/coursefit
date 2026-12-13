import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { pageMeta, route } from "@/stories/page";
import { CareersScreen } from "./CareersScreen";

/** /roadmap/seniors/careers: 같은 조합·트랙 선배의 졸업 후 진로 */
const meta = {
  title: "페이지/로드맵/취업현황",
  component: CareersScreen,
  ...pageMeta,
} satisfies Meta<typeof CareersScreen>;

export default meta;
type Story = StoryObj<typeof meta>;

export const 내조합: Story = {
  name: "내 조합",
  parameters: route("/roadmap/seniors/careers", { query: { group: "combo" } }),
};

export const 일트랙: Story = {
  name: "내 1트랙",
  parameters: route("/roadmap/seniors/careers", { query: { group: "track1" } }),
};
