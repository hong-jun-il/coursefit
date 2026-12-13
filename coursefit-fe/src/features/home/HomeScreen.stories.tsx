import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { pageMeta, route } from "@/stories/page";
import { HomeScreen } from "./HomeScreen";

/** /home: 졸업요건 진행 현황과 로드맵 달성률 */
const meta = {
  title: "페이지/홈/홈",
  component: HomeScreen,
  ...pageMeta,
} satisfies Meta<typeof HomeScreen>;

export default meta;
type Story = StoryObj<typeof meta>;

export const 트랙확정: Story = { name: "트랙 확정 (3학년)", parameters: route("/home") };

/** 트랙을 정하기 전: 탐색 로드맵의 조합을 본다 */
export const 새내기: Story = {
  name: "새내기 (탐색)",
  parameters: route("/home", { student: "freshman" }),
};
