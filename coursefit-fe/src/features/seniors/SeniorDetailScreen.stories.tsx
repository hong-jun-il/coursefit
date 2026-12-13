import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { pageMeta, route } from "@/stories/page";
import { fixture } from "@/stories/mockApi";
import { SeniorDetailScreen } from "./SeniorDetailScreen";

/** /roadmap/seniors/[id]: 선배 한 명의 로드맵 */
const meta = {
  title: "페이지/로드맵/선배 로드맵 상세",
  component: SeniorDetailScreen,
  ...pageMeta,
} satisfies Meta<typeof SeniorDetailScreen>;

export default meta;
type Story = StoryObj<typeof meta>;

const ids = fixture("confirmed", "ids") as Record<string, number>;

export const 기본: Story = {
  name: "선배 로드맵 상세",
  parameters: route(`/roadmap/seniors/${ids.senior}`, { params: { id: String(ids.senior) } }),
};
