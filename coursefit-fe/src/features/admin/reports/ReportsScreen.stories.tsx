import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { adminRoute, pageMeta } from "@/stories/page";
import { ReportsScreen } from "./ReportsScreen";

/** /admin/reports: 커뮤니티의 신고 처리 */
const meta = {
  title: "페이지/관리자/신고",
  component: ReportsScreen,
  ...pageMeta,
} satisfies Meta<typeof ReportsScreen>;

export default meta;
type Story = StoryObj<typeof meta>;

export const 처리전: Story = {
  name: "처리 전",
  parameters: adminRoute("/admin/reports"),
};

export const 처리완료: Story = {
  name: "처리 완료",
  parameters: adminRoute("/admin/reports", { query: { tab: "done" } }),
};

export const 신고없음: Story = {
  name: "신고가 없을 때",
  parameters: adminRoute("/admin/reports", {
    api: { "GET /admin/reports?tab=pending": { counts: { pending: 0, done: 6 }, items: [] } },
  }),
};

export const 커뮤니티운영: Story = {
  name: "커뮤니티 운영",
  parameters: adminRoute("/admin/reports", { admin: "community" }),
};
