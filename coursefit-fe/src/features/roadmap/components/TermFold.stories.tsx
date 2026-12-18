import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import type { RoadmapItem, RoadmapTerm } from "@/types/roadmap";
import { TermFold } from "./TermFold";

// 가상의 학기. 실제 학생 정보가 아니다.
const course = (
  name: string,
  tag: string,
  major: RoadmapItem["major"],
  grade: string | null = null,
): RoadmapItem => ({
  kind: grade ? "course" : "plan",
  name,
  tag,
  major,
  credits: 3,
  grade,
  removable: !grade,
});

const done: RoadmapTerm = {
  year: 2,
  term: 1,
  state: "done",
  credits: 12,
  gpa: 3.8,
  max_credits: 19,
  deletable: false,
  items: [
    course("자료구조", "1트랙", "전필", "A+"),
    course("이산수학", "1트랙", "전기", "A0"),
    course("데이터베이스", "2트랙", "전선", "B+"),
    course("글쓰기", "교양", null, "A0"),
  ],
};

const planned: RoadmapTerm = {
  year: 4,
  term: 1,
  state: "planned",
  credits: 12,
  gpa: null,
  max_credits: 19,
  deletable: false,
  items: [
    course("캡스톤디자인", "1트랙", "전필"),
    course("머신러닝", "2트랙", "전선"),
    course("확률과통계", "2트랙", "전기"),
    course("자유선택", "자유선택", null),
    {
      kind: "program",
      name: "취업 캠프",
      tag: "비교과",
      credits: null,
      points: 20,
      grade: null,
      removable: true,
    },
  ],
};

const meta = {
  title: "컴포넌트/로드맵/학기 한 줄",
  component: TermFold,
  args: { open: true, onToggle: fn(), onAdd: fn(), onDetail: fn(), onRetry: fn(), term: planned },
  decorators: [
    (Story) => (
      <div className="mx-auto max-w-[390px] p-4">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof TermFold>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 계획 학기: 과목 이름 옆에 전필·전선·전기 태그가 붙는다. */
export const 계획학기: Story = { name: "계획 학기" };

/** 지난 학기: 들은 과목도 같은 태그를 쓴다. 교양은 태그가 없다. */
export const 지난학기: Story = { name: "지난 학기", args: { term: done } };

const missed = (name: string, extra: Partial<RoadmapItem>): RoadmapItem => ({
  ...course(name, "1트랙", "전선"),
  missed: true,
  again: null,
  ...extra,
});

/** 지난 학기에 담았지만 못 들은 과목: 다시 담기 전, 다시 담은 뒤, 과목을 정하지 않은 자리 */
export const 못들은과목: Story = {
  name: "못 들은 과목",
  args: {
    term: {
      ...done,
      items: [
        ...done.items,
        missed("컴퓨터그래픽스", { retry: true }),
        missed("소프트웨어공학", { again: { year: 4, term: 1 } }),
        missed("선택필수교양", { tag: "교양", major: null }),
      ],
    },
  },
};
