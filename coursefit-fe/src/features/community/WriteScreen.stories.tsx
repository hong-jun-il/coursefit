import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { pageMeta, route } from "@/stories/page";
import { WriteScreen } from "./WriteScreen";

/** /community/new: 내 트랙에 글을 쓴다 */
const meta = {
  title: "페이지/커뮤니티/글쓰기",
  component: WriteScreen,
  ...pageMeta,
} satisfies Meta<typeof WriteScreen>;

export default meta;
type Story = StoryObj<typeof meta>;

export const 기본: Story = {
  name: "글쓰기",
  parameters: route("/community/new"),
};
