import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { pageMeta, route } from "@/stories/page";
import { ConsentScreen } from "./ConsentScreen";

/** /my/consent: 수집·이용 동의 내역 */
const meta = {
  title: "페이지/MY/동의 내역",
  component: ConsentScreen,
  ...pageMeta,
} satisfies Meta<typeof ConsentScreen>;

export default meta;
type Story = StoryObj<typeof meta>;

export const 기본: Story = {
  name: "동의 내역",
  parameters: route("/my/consent"),
};
