/**
 * 홈의 학사제도 카드와 제도 설명 시트에 보여줄 내용 (시안 2i-1, 2i-2).
 * 출처: 학교 학사제도 안내, 한성대_교육과정_자료/02_졸업요건_공통.md, 트랙가이드북. 자료에서 확인한 것만 적는다.
 */
export type AcademicSystem = {
  id: string;
  name: string;
  /** 설명. 문단마다 한 줄 */
  text: string[];
  /** 아래 큰 버튼. 로드맵에 담을 것이 없는 제도에는 두지 않는다 */
  action?: string;
};

export const ACADEMIC_SYSTEMS: AcademicSystem[] = [
  {
    id: "credit",
    name: "학점 인정 과정",
    text: ["교환학생, 현장실습, 창업, 진로탐색 활동을 학점으로 인정받는 제도예요."],
    action: "로드맵에 담기",
  },
  {
    id: "md",
    name: "MD (Micro Degree)",
    text: ["실무 중심 과목을 9학점 들으면 이수를 인정받는 과정이에요."],
    action: "MD 고르기",
  },
  {
    id: "summer",
    name: "상상더학기",
    text: ["2학기에 들을 과목을 여름방학에 9학점까지 미리 들을 수 있어요."],
  },
  {
    id: "online",
    name: "K-MOOC · 군e-러닝",
    text: [
      "K-MOOC는 재학 중 3학점, 한성대 강좌를 더하면 6학점까지 교양으로 인정받아요.",
      "군e-러닝은 군 복무 중에 듣고 6학점까지 교양으로 인정받아요.",
    ],
    action: "로드맵에 담기",
  },
  {
    id: "intensive",
    name: "집중이수제",
    text: ["15주 수업을 8주 만에 끝내는 방식이에요."],
  },
];
