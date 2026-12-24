import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { pageMeta, route } from "@/stories/page";
import { PrivacyScreen } from "./PrivacyScreen";

/** /my/privacy: 개인정보 처리방침 */
const meta = {
  title: "페이지/MY/개인정보 처리방침",
  component: PrivacyScreen,
  ...pageMeta,
} satisfies Meta<typeof PrivacyScreen>;

export default meta;
type Story = StoryObj<typeof meta>;

export const 기본: Story = {
  name: "개인정보 처리방침",
  parameters: route("/my/privacy"),
};
