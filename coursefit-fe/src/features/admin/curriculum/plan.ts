import type { CurriculumCourse, PlanItem, PlanSpot } from "@/types/admin";

export const YEARS = [1, 2, 3, 4];
export const HALVES = [1, 2];

/** 같은 과목인지 가리는 값. 과목코드가 없으면 이름으로 본다 */
export const keyOf = (course: { code: string | null; name: string }) => course.code ?? course.name;
/** 학년과 학기를 "2-1"로 */
export const spotName = ({ year, term }: PlanSpot) => `${year}-${term}`;
export const toSpot = (name: string): PlanSpot => {
  const [year, term] = name.split("-").map(Number);
  return { year, term };
};
export const sameSpot = (a: PlanSpot, b: PlanSpot) => a.year === b.year && a.term === b.term;

/** 전공기초와 전공필수는 필수로, 나머지는 추천으로 넣는다 */
export const mustByDefault = (course: CurriculumCourse) =>
  course.category === "전기" || course.category === "전필";

export const place = (course: CurriculumCourse, spot: PlanSpot, must: boolean): PlanItem => ({
  code: course.code,
  name: course.name,
  ...spot,
  must,
});

/** 화면에 놓을 과목: 놓은 것에 편성표의 이수구분과 학점을 붙인다. */
export type Placed = PlanItem & { category: string | null; credits: number; tag: string | null };

/** 편성표에서 빠진 과목은 폐강으로 본다. */
export function withCourse(item: PlanItem, courses: Map<string, CurriculumCourse>): Placed {
  const course = courses.get(keyOf(item));
  return {
    ...item,
    category: course?.category ?? null,
    credits: course?.credits ?? 0,
    tag: course ? course.tags[item.term - 1] : "폐강",
  };
}

/** 저장할 모양. 학기 순서로 놓고, 한 학기 안의 위아래 순서는 그대로 둔다 */
export const inOrder = (items: PlanItem[]) =>
  YEARS.flatMap((year) =>
    HALVES.flatMap((term) => items.filter((item) => sameSpot(item, { year, term }))),
  );

/** 놓은 것이 같은지. 학기마다의 위아래 순서까지 본다 */
export const samePlan = (a: PlanItem[], b: PlanItem[]) => {
  const text = (items: PlanItem[]) =>
    inOrder(items)
      .map((item) => `${keyOf(item)} ${spotName(item)} ${item.must}`)
      .join("\n");
  return text(a) === text(b);
};

/** 과목 하나를 다른 학기나 같은 학기의 다른 자리로 옮긴다. index는 그 과목을 뺀 목록에서의 자리다 */
export function move(items: PlanItem[], key: string, spot: PlanSpot, index: number): PlanItem[] {
  const item = items.find((other) => keyOf(other) === key);
  if (!item) return items;
  const rest = items.filter((other) => other !== item);
  const there = rest.filter((other) => sameSpot(other, spot));
  there.splice(index, 0, { ...item, ...spot });
  return [...rest.filter((other) => !sameSpot(other, spot)), ...there];
}
