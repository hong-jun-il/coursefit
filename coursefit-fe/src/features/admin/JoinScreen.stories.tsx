import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { adminRoute, pageMeta } from "@/stories/page";
import { JoinScreen } from "./JoinScreen";

/** /admin/join: 초대 링크로 들어와 비밀번호를 정한다 */
const meta = {
  title: "페이지/관리자/비밀번호 정하기",
  component: JoinScreen,
  ...pageMeta,
} satisfies Meta<typeof JoinScreen>;

export default meta;
type Story = StoryObj<typeof meta>;

export const 기본: Story = {
  name: "비밀번호 정하기",
  parameters: adminRoute("/admin/join", {
    api: {
      "POST /admin/link": {
        name: "창의융합대학",
        email: "convergence@example.com",
        role: "college",
        college: "창의융합대학",
        menus: [],
      },
    },
  }),
  // 링크에 든 값은 주소의 # 뒤에 있다
  loaders: [
    () => {
      window.location.hash = "story";
      return {};
    },
  ],
};
