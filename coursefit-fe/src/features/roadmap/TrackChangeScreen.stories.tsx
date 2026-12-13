import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { pageMeta, route } from "@/stories/page";
import { TrackChangeScreen } from "./TrackChangeScreen";

/** /roadmap/track-change: 실제로 바꾸지 않고, 바꿨을 때의 졸업요건을 미리 본다 */
const meta = {
  title: "페이지/로드맵/트랙 바꿔보기",
  component: TrackChangeScreen,
  ...pageMeta,
} satisfies Meta<typeof TrackChangeScreen>;

export default meta;
type Story = StoryObj<typeof meta>;

export const 기본: Story = {
  name: "트랙 바꿔보기",
  parameters: route("/roadmap/track-change"),
};
