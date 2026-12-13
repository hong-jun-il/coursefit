import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { pageMeta, route } from "@/stories/page";
import { PagePlaceholder } from "./PagePlaceholder";

/** /timetable: 아직 자리만 있는 페이지 */
const meta = {
  title: "페이지/시간표/시간표",
  component: PagePlaceholder,
  ...pageMeta,
} satisfies Meta<typeof PagePlaceholder>;

export default meta;
type Story = StoryObj<typeof meta>;

export const 기본: Story = {
  name: "시간표",
  args: { name: "시간표" },
  parameters: route("/timetable"),
};
