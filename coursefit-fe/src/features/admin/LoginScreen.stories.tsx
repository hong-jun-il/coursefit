import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { adminRoute, pageMeta } from "@/stories/page";
import { LoginScreen } from "./LoginScreen";

/** /admin/login: 관리자 로그인 */
const meta = {
  title: "페이지/관리자/로그인",
  component: LoginScreen,
  ...pageMeta,
} satisfies Meta<typeof LoginScreen>;

export default meta;
type Story = StoryObj<typeof meta>;

export const 기본: Story = {
  name: "로그인",
  parameters: adminRoute("/admin/login"),
};
