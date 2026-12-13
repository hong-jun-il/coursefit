import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { pageMeta, route } from "@/stories/page";
import { fixture } from "@/stories/mockApi";
import { PostScreen } from "./PostScreen";

/** /community/[id]: 글과 댓글 */
const meta = {
  title: "페이지/커뮤니티/글 상세",
  component: PostScreen,
  ...pageMeta,
} satisfies Meta<typeof PostScreen>;

export default meta;
type Story = StoryObj<typeof meta>;

const ids = fixture("confirmed", "ids") as Record<string, number>;

export const 남의글: Story = {
  name: "남의 글",
  parameters: route(`/community/${ids.post}`, { params: { id: String(ids.post) } }),
};

export const 내글: Story = {
  name: "내 글",
  parameters: route(`/community/${ids.my_post}`, {
    params: { id: String(ids.my_post) },
    query: { from: "mine" },
  }),
};
