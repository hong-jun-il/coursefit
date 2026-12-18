import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import type { DockGroup, RoadmapItem, RoadmapTerm } from "@/types/roadmap";
import { RequirementDock } from "./RequirementDock";
import { TermFold } from "./TermFold";

// 가상의 학생과 계획. 실제 학생 정보가 아니다.
const course = (name: string, tag: string, major: RoadmapItem["major"]): RoadmapItem => ({
  kind: "plan",
  name,
  tag,
  major,
  credits: 3,
  grade: null,
  removable: true,
});

const terms: RoadmapTerm[] = [
  {
    year: 4,
    term: 1,
    state: "planned",
    credits: 18,
    gpa: null,
    max_credits: 18,
    deletable: false,
    items: [
      course("모바일 캡스톤디자인", "1트랙", "전필"),
      course("데이터마이닝", "2트랙", "전필"),
      course("확률과통계", "2트랙", "전기"),
    ],
  },
  {
    year: 4,
    term: 2,
    state: "planned",
    credits: 15,
    gpa: null,
    max_credits: 18,
    deletable: false,
    items: [
      course("모바일프로그래밍 응용", "1트랙", "전선"),
      course("웹서버프로그래밍", "2트랙", "전선"),
    ],
  },
];

const short: DockGroup[] = [
  {
    title: "1트랙 모바일소프트웨어",
    rows: [
      { label: "전기", kind: "전기", done: 3, planned: 0, required: 3 },
      { label: "전필", kind: "전필", done: 9, planned: 6, required: 15 },
      { label: "전선", kind: "전선", done: 18, planned: 3, required: 21 },
    ],
  },
  {
    title: "2트랙 빅데이터",
    rows: [
      { label: "전기", kind: "전기", done: 3, planned: 0, required: 3 },
      { label: "전필", kind: "전필", done: 9, planned: 3, required: 15 },
      { label: "전선", kind: "전선", done: 9, planned: 12, required: 21 },
    ],
  },
  {
    title: "교양",
    rows: [
      { label: "교필", kind: "교양", done: 13, planned: 0, required: 13 },
      { label: "선필교", kind: "교양", done: 12, planned: 0, required: 15 },
      { label: "분야", kind: "교양", done: 3, planned: 0, required: 4, unit: "개" },
      { label: "자율", kind: "교양", done: 3, planned: 0, required: 3 },
    ],
  },
  {
    title: null,
    rows: [
      { label: "자유선택", kind: "plain", done: 17, planned: 4, required: 21 },
      { label: "비교과", kind: "plain", done: 520, planned: 50, required: 800, unit: "P" },
    ],
  },
];

/** 계획으로 모두 채운 경우: 남은 것을 계획에 넣었다고 친다 */
const full: DockGroup[] = short.map((g) => ({
  ...g,
  rows: g.rows.map((r) => ({ ...r, planned: Math.max(r.planned, r.required - r.done) })),
}));

const meta = {
  title: "컴포넌트/로드맵/학사모 졸업요건",
  component: RequirementDock,
  parameters: {
    docs: {
      description: {
        component: "오른쪽 아래에 고정된 학사모 버튼. 누르면 그 자리에서 졸업요건 카드로 펼쳐진다.",
      },
    },
  },
  args: { groups: short, roadmapName: "로드맵 1" },
  decorators: [
    (Story) => (
      <div className="relative mx-auto flex h-[760px] max-w-[390px] flex-col bg-white">
        <div className="flex flex-col gap-2 px-4 pt-4">
          {terms.map((term) => (
            <TermFold
              key={`${term.year}-${term.term}`}
              term={term}
              open
              onToggle={fn()}
              onAdd={fn()}
              onDetail={fn()}
              onRetry={fn()}
            />
          ))}
        </div>
        <div className="border-surface-2 mt-auto h-[84px] flex-none border-t" />
        {/* 앱에서는 네브바 위 영역 전체가 이 자리다. 버튼은 학기 목록 위에 떠 있다 */}
        <div className="absolute inset-x-0 top-0 bottom-[84px]">
          <Story />
        </div>
      </div>
    ),
  ],
} satisfies Meta<typeof RequirementDock>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 계획이 모자란 경우: 빨간 숫자가 붙는다 */
export const 모자람: Story = { name: "계획이 모자랄 때" };

/** 계획으로 다 채운 경우: 숫자가 없다 */
export const 다채움: Story = { name: "다 채웠을 때", args: { groups: full } };
