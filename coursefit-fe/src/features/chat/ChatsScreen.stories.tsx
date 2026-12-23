import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { pageMeta, route } from "@/stories/page";
import { NoRoom } from "./ChatsScreen";

/** /my/chats: 채팅 목록. 목록은 레이아웃(stories/page.tsx)이 그리고, 이 화면은 데스크톱의 오른쪽 칸이다 */
const meta = {
  title: "페이지/MY/채팅 목록",
  component: NoRoom,
  ...pageMeta,
} satisfies Meta<typeof NoRoom>;

export default meta;
type Story = StoryObj<typeof meta>;

export const 기본: Story = {
  name: "채팅 목록",
  parameters: route("/my/chats"),
};

export const 빈목록: Story = {
  name: "채팅이 없을 때",
  parameters: route("/my/chats", {
    api: {
      "GET /chat/me": { live: false, socket: null, unread: 0 },
      "GET /chat/rooms": { items: [] },
    },
  }),
};
