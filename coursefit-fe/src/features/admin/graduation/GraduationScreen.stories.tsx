import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { adminRoute, pageMeta } from "@/stories/page";
import { GraduationScreen } from "./GraduationScreen";

/** /admin/graduation: 학번별 공통 요건과 트랙 졸업 인증 */
const meta = {
  title: "페이지/관리자/졸업요건",
  component: GraduationScreen,
  ...pageMeta,
} satisfies Meta<typeof GraduationScreen>;

export default meta;
type Story = StoryObj<typeof meta>;

export const 공통요건: Story = {
  name: "공통 요건",
  parameters: adminRoute("/admin/graduation"),
};

export const 학부별요건: Story = {
  name: "학부별 요건",
  parameters: adminRoute("/admin/graduation", { query: { tab: "units", unit: "eng-4896" } }),
};

export const 꼭할항목이있는학과: Story = {
  name: "꼭 할 항목이 있는 학과",
  parameters: adminRoute("/admin/graduation", { query: { tab: "units", unit: "crecon-2779" } }),
};

export const 단과대관리자: Story = {
  name: "단과대 관리자",
  parameters: adminRoute("/admin/graduation", { admin: "college", query: { unit: "eng-4896" } }),
};
