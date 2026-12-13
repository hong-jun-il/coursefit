import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { pageMeta, route } from "@/stories/page";
import { ProgramsScreen } from "./ProgramsScreen";

/** /home/programs: 지금 신청할 수 있는 비교과 프로그램 */
const meta = {
  title: "페이지/홈/비교과 전체",
  component: ProgramsScreen,
  ...pageMeta,
} satisfies Meta<typeof ProgramsScreen>;

export default meta;
type Story = StoryObj<typeof meta>;

export const 기본: Story = {
  name: "비교과 전체",
  parameters: route("/home/programs"),
};
