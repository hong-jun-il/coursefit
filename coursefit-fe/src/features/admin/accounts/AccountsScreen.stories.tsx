import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { adminRoute, pageMeta } from "@/stories/page";
import { AccountsScreen } from "./AccountsScreen";

/** /admin/accounts: 관리자 초대와 역할 */
const meta = {
  title: "페이지/관리자/관리자 계정",
  component: AccountsScreen,
  ...pageMeta,
} satisfies Meta<typeof AccountsScreen>;

export default meta;
type Story = StoryObj<typeof meta>;

export const 기본: Story = {
  name: "관리자 계정",
  parameters: adminRoute("/admin/accounts"),
};
