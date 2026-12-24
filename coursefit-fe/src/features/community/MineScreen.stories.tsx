import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { pageMeta, route } from "@/stories/page";
import { MineScreen } from "./MineScreen";

/** /community/mine: 내가 쓴 글, 댓글 단 글, 좋아요한 글, 북마크 */
const meta = {
  title: "페이지/커뮤니티/내 글",
  component: MineScreen,
  ...pageMeta,
} satisfies Meta<typeof MineScreen>;

export default meta;
type Story = StoryObj<typeof meta>;

export const 기본: Story = {
  name: "내 글",
  parameters: route("/community/mine"),
};
