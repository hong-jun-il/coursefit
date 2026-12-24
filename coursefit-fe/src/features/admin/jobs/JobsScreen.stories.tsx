import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { adminRoute, pageMeta } from "@/stories/page";
import { JobsScreen } from "./JobsScreen";

/** /admin/jobs: 정해진 시각에 도는 작업과 실행 기록 */
const meta = {
  title: "페이지/관리자/자동 작업",
  component: JobsScreen,
  ...pageMeta,
} satisfies Meta<typeof JobsScreen>;

export default meta;
type Story = StoryObj<typeof meta>;

export const 기본: Story = {
  name: "자동 작업",
  parameters: adminRoute("/admin/jobs"),
};
