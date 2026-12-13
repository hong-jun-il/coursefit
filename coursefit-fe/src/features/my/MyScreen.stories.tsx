import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { pageMeta, route } from "@/stories/page";
import { MyScreen } from "./MyScreen";

/** /my: 내 정보와 앱 설정 */
const meta = {
  title: "페이지/MY/MY",
  component: MyScreen,
  ...pageMeta,
} satisfies Meta<typeof MyScreen>;

export default meta;
type Story = StoryObj<typeof meta>;

export const 기본: Story = {
  name: "MY",
  parameters: route("/my"),
};
