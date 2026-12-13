import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { pageMeta, route } from "@/stories/page";
import { LoginScreen } from "./LoginScreen";

/** /onboarding: 종정시 로그인 */
const meta = {
  title: "페이지/온보딩/로그인",
  component: LoginScreen,
  ...pageMeta,
} satisfies Meta<typeof LoginScreen>;

export default meta;
type Story = StoryObj<typeof meta>;

export const 기본: Story = {
  name: "로그인",
  parameters: route("/onboarding", { student: null }),
};
