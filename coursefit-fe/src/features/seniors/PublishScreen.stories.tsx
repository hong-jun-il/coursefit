import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { pageMeta, route } from "@/stories/page";
import { PublishScreen } from "./PublishScreen";

/** /roadmap/publish: 내 로드맵을 후배에게 공개하는 설정 */
const meta = {
  title: "페이지/로드맵/내 로드맵 공개",
  component: PublishScreen,
  ...pageMeta,
} satisfies Meta<typeof PublishScreen>;

export default meta;
type Story = StoryObj<typeof meta>;

export const 기본: Story = {
  name: "공개 설정",
  parameters: route("/roadmap/publish"),
};
