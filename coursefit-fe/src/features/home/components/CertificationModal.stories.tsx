import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import type { CertTrack, HomeView } from "@/types/home";
import certification from "../../../../../coursefit-be/data/catalog/track_certification.json";
import catalog from "../../../../../coursefit-be/data/catalog/units.json";
import { CertificationModal } from "./CertificationModal";

// 백엔드가 쓰는 카탈로그를 그대로 읽는다. 가이드북 기준이 바뀌어 JSON을 다시 만들면 스토리도 따라 바뀐다.
type Unit = { id: string; name: string; college: string };
type Criteria = { min: number | null; options: { text: string }[] };

const units = catalog.units as Unit[];
const criteria = certification.tracks as Record<string, Criteria>;
const colleges = [...new Set(units.map((u) => u.college))];

function toTrack(unit: Unit, slot: number): CertTrack {
  const c = criteria[unit.id];
  return {
    slot,
    unit_id: unit.id,
    name: unit.name,
    passed: false,
    min: c?.min ?? null,
    options: (c?.options ?? []).map((o) => ({ text: o.text, matches: [] })),
  };
}

type Certs = NonNullable<HomeView["requirements"]["certs"]>;

function certsOf(tracks: CertTrack[]): Certs {
  return {
    done: tracks.filter((t) => t.passed).length,
    total: tracks.length,
    missing: tracks.filter((t) => !t.passed).map((t) => t.slot),
    submit_term: { year: 4, term: 2, current: false },
    tracks,
  };
}

const byId = (id: string) => units.find((u) => u.id === id)!;

type Args = { first: string; second: string; onClose: () => void };

const meta = {
  title: "컴포넌트/홈/트랙 졸업 인증",
  parameters: {
    docs: {
      description: {
        component:
          "2026 트랙가이드북의 트랙(전공) 역량 인증기준(`coursefit-be/data/catalog/track_certification.json`)을 학부마다 보여 준다. 실제 화면에는 1·2트랙 두 개만 나온다.",
      },
    },
  },
  args: { first: "eng-4889", second: "eng-4910", onClose: fn() },
  argTypes: {
    first: {
      name: "1트랙",
      control: "select",
      options: units.map((u) => u.id),
      labels: Object.fromEntries(units.map((u) => [u.id, `${u.college} · ${u.name}`])),
    },
    second: {
      name: "2트랙",
      control: "select",
      options: units.map((u) => u.id),
      labels: Object.fromEntries(units.map((u) => [u.id, `${u.college} · ${u.name}`])),
    },
  },
  render: ({ first, second, onClose }) => (
    <CertificationModal
      certs={certsOf([toTrack(byId(first), 1), toTrack(byId(second), 2)])}
      onClose={onClose}
    />
  ),
} satisfies Meta<Args>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 컨트롤에서 1트랙·2트랙을 아무 단위로 바꿔 볼 수 있다. */
export const 직접고르기: Story = { name: "직접 고르기" };

/** 한 대학의 단위를 모두 한 모달에 늘어놓는다. 트랙 앞 숫자는 순번이다. */
function collegeStory(college: string): Story {
  const list = units.filter((u) => u.college === college);
  return {
    name: college,
    parameters: { controls: { disable: true } },
    render: ({ onClose }) => (
      <CertificationModal
        certs={certsOf(list.map((u, i) => toTrack(u, i + 1)))}
        onClose={onClose}
      />
    ),
  };
}

export const 인문예술 = collegeStory(colleges[0]);
export const 사회과학 = collegeStory(colleges[1]);
export const 디자인 = collegeStory(colleges[2]);
export const 공학 = collegeStory(colleges[3]);
export const 창의융합 = collegeStory(colleges[4]);

/** 로드맵에서 기준을 채울 항목을 찾았을 때와, 통과했을 때의 모양. */
export const 상태: Story = {
  name: "이수·계획·통과 표시",
  parameters: { controls: { disable: true } },
  render: ({ onClose }) => {
    const first = toTrack(byId("eng-4889"), 1);
    first.options[0].matches = [{ name: "캡스톤디자인", year: 4, term: 1, state: "planned" }];
    first.options[1].matches = [{ name: "정보처리기사", year: 3, term: 2, state: "done" }];
    const second = { ...toTrack(byId("hmnart-5629"), 2), passed: true };
    return <CertificationModal certs={certsOf([first, second])} onClose={onClose} />;
  },
};
