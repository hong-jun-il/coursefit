import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { adminBook } from "@/stories/mockApi";
import { adminRoute, pageMeta } from "@/stories/page";
import type { DemandView } from "@/types/admin";
import { DemandScreen } from "./DemandScreen";

/** /admin/demand: 과목마다 시간표에 담은 학생과 로드맵에 넣은 학생 */
const meta = {
  title: "페이지/관리자/수강 수요",
  component: DemandScreen,
  ...pageMeta,
} satisfies Meta<typeof DemandScreen>;

export default meta;
type Story = StoryObj<typeof meta>;

const KEY = `GET /admin/demand?division=${encodeURIComponent("컴퓨터공학부")}`;
const view = adminBook("all")[KEY] as DemandView;
/** 강의시간표가 없으면 편성된 과목이 모두 아직 열리지 않은 것이다 */
const planned = view.opened.map((course) => ({ ...course, year: 3, term: 1 }));

export const 기본: Story = {
  name: "개설 과목",
  parameters: adminRoute("/admin/demand"),
};

export const 강의시간표가나오기전: Story = {
  name: "강의시간표가 나오기 전",
  parameters: adminRoute("/admin/demand", {
    api: { [KEY]: { ...view, released: false, opened: [], not_opened: planned } },
  }),
};
