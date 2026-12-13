import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { pageMeta, route } from "@/stories/page";
import { NoticesScreen } from "./NoticesScreen";

/** /home/notices: 학교 홈페이지의 공지 */
const meta = {
  title: "페이지/홈/학사공지",
  component: NoticesScreen,
  ...pageMeta,
} satisfies Meta<typeof NoticesScreen>;

export default meta;
type Story = StoryObj<typeof meta>;

export const 기본: Story = {
  name: "학사공지",
  parameters: route("/home/notices"),
};
