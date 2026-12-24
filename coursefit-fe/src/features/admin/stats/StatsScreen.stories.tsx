import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { adminRoute, pageMeta } from "@/stories/page";
import { StatsScreen } from "./StatsScreen";

/** /admin/stats: 트랙 조합과 학기별 활동 */
const meta = {
  title: "페이지/관리자/학생 통계",
  component: StatsScreen,
  ...pageMeta,
} satisfies Meta<typeof StatsScreen>;

export default meta;
type Story = StoryObj<typeof meta>;

export const 트랙조합: Story = {
  name: "트랙 조합",
  parameters: adminRoute("/admin/stats", { query: { college: "IT공과대학" } }),
};

export const 학기별활동: Story = {
  name: "학기별 활동",
  parameters: adminRoute("/admin/stats", {
    query: { tab: "activities", college: "IT공과대학" },
  }),
};

export const 계획한활동: Story = {
  name: "계획한 활동",
  parameters: adminRoute("/admin/stats", {
    query: { tab: "activities", college: "IT공과대학", mode: "planned" },
  }),
};
