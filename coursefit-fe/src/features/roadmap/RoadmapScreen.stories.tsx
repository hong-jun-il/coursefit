import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { pageMeta, route } from "@/stories/page";
import { RoadmapScreen } from "./RoadmapScreen";

/** /roadmap: 확정 로드맵의 학기별 목록, 또는 탐색 로드맵의 조합 */
const meta = {
  title: "페이지/로드맵/로드맵",
  component: RoadmapScreen,
  ...pageMeta,
} satisfies Meta<typeof RoadmapScreen>;

export default meta;
type Story = StoryObj<typeof meta>;

export const 확정: Story = {
  name: "확정 로드맵 (3학년)",
  parameters: route("/roadmap"),
};

/** 트랙을 정하기 전: 조합마다 들을 과목을 본다. 학사모 버튼은 나오지 않는다 */
export const 탐색: Story = {
  name: "탐색 로드맵 (새내기)",
  parameters: route("/roadmap", { student: "freshman" }),
};
