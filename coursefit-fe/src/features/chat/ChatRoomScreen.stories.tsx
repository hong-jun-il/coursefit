import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fixture } from "@/stories/mockApi";
import { pageMeta, route } from "@/stories/page";
import type { ChatRoomView } from "@/types/chat";
import { ChatRoomScreen } from "./ChatRoomScreen";

/** /my/chats/[id]: 채팅방 */
const meta = {
  title: "페이지/MY/채팅방",
  component: ChatRoomScreen,
  ...pageMeta,
} satisfies Meta<typeof ChatRoomScreen>;

export default meta;
type Story = StoryObj<typeof meta>;

const ids = fixture("confirmed", "ids") as Record<string, number>;

/** 선배와의 채팅방. change를 주면 그 방의 응답을 바꾼다 */
function senior(change?: Partial<ChatRoomView>) {
  const key = `GET /chat/rooms/${ids.chat}`;
  const room = fixture("confirmed", key) as ChatRoomView;
  return route(`/my/chats/${ids.chat}`, {
    params: { id: String(ids.chat) },
    api: change && { [key]: { ...room, ...change } },
  });
}

export const 선배와: Story = {
  name: "선배와의 채팅",
  parameters: senior(),
};

export const 후배와: Story = {
  name: "후배와의 채팅",
  parameters: route(`/my/chats/${ids.junior_chat}`, { params: { id: String(ids.junior_chat) } }),
};

export const 첫대화: Story = {
  name: "아직 말이 없을 때",
  parameters: senior({ messages: [] }),
};

export const 차단한방: Story = {
  name: "차단한 채팅",
  parameters: senior({ blocked: true }),
};

export const 막힌방: Story = {
  name: "보낼 수 없는 채팅",
  parameters: senior({ closed: true }),
};
