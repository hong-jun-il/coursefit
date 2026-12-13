import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { pageMeta, route } from "@/stories/page";
import { fixture } from "@/stories/mockApi";
import { EditScreen } from "./EditScreen";

/** /community/[id]/edit: 내 글을 고친다 */
const meta = {
  title: "페이지/커뮤니티/글 수정",
  component: EditScreen,
  ...pageMeta,
} satisfies Meta<typeof EditScreen>;

export default meta;
type Story = StoryObj<typeof meta>;

const ids = fixture("confirmed", "ids") as Record<string, number>;

export const 기본: Story = {
  name: "글 수정",
  parameters: route(`/community/${ids.my_post}/edit`, { params: { id: String(ids.my_post) } }),
};
