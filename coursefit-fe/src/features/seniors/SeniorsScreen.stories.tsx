import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { pageMeta, route } from "@/stories/page";
import { SeniorsScreen } from "./SeniorsScreen";

/** /roadmap/seniors: 이번 학기 비교, 랭킹, 저장함 */
const meta = {
  title: "페이지/로드맵/선배 로드맵",
  component: SeniorsScreen,
  ...pageMeta,
} satisfies Meta<typeof SeniorsScreen>;

export default meta;
type Story = StoryObj<typeof meta>;

export const 기본: Story = {
  name: "선배 로드맵",
  parameters: route("/roadmap/seniors"),
};
