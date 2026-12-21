import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { adminRoute, pageMeta } from "@/stories/page";
import { CurriculumScreen } from "./CurriculumScreen";

/** /admin/curriculum: 학년·학기마다 추천하거나 꼭 들을 과목을 놓는다 */
const meta = {
  title: "페이지/관리자/교육과정",
  component: CurriculumScreen,
  ...pageMeta,
} satisfies Meta<typeof CurriculumScreen>;

export default meta;
type Story = StoryObj<typeof meta>;

export const 기본: Story = {
  name: "과목을 놓은 학년도",
  parameters: adminRoute("/admin/curriculum", { query: { unit: "eng-4896", cohort: "2026" } }),
};

export const 비어있을때: Story = {
  name: "비어 있는 학년도",
  parameters: adminRoute("/admin/curriculum", { query: { unit: "eng-4896", cohort: "2027" } }),
};

export const 단과대관리자: Story = {
  name: "단과대 관리자",
  parameters: adminRoute("/admin/curriculum", {
    admin: "college",
    query: { unit: "eng-4896", cohort: "2026" },
  }),
};
