import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { pageMeta, route } from "@/stories/page";
import { fixture } from "@/stories/mockApi";
import { ProgramDetailScreen } from "./ProgramDetailScreen";

/** /home/programs/[id]: 프로그램 한 건 */
const meta = {
  title: "페이지/홈/비교과 상세",
  component: ProgramDetailScreen,
  ...pageMeta,
} satisfies Meta<typeof ProgramDetailScreen>;

export default meta;
type Story = StoryObj<typeof meta>;

const ids = fixture("confirmed", "ids") as Record<string, number>;

export const 기본: Story = {
  name: "비교과 상세",
  parameters: route(`/home/programs/${ids.program}`, { params: { id: String(ids.program) } }),
};
