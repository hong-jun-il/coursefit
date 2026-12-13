import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { pageMeta, route } from "@/stories/page";
import { CommunityScreen } from "./CommunityScreen";

/** /community: 내 트랙의 글 목록 */
const meta = {
  title: "페이지/커뮤니티/목록",
  component: CommunityScreen,
  ...pageMeta,
} satisfies Meta<typeof CommunityScreen>;

export default meta;
type Story = StoryObj<typeof meta>;

export const 기본: Story = {
  name: "글 목록",
  parameters: route("/community"),
};
