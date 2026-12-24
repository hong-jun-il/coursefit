import type { Graduation, GraduationStandard, LiberalCourse } from "@/types/admin";

type Range = Pick<GraduationStandard, "cohort_from" | "cohort_to">;

/** 학번 묶음의 이름: "2019~2023학번", "2024학번 이후", 한 해뿐이면 "2018학번" */
export function rangeName({ cohort_from: from, cohort_to: to }: Range): string {
  if (to === null) return `${from}학번 이후`;
  return from === to ? `${from}학번` : `${from}~${to}학번`;
}

/** 묶음 아래에 적는 입학 시기 */
export function entryName({ cohort_from: from, cohort_to: to }: Range): string {
  if (to === null) return `${from}학년도 1학기 입학부터`;
  return `${from === to ? from : `${from}~${to}`}학년도 입학`;
}

/** 전공 학점의 합계. 융합전공Ⅰ의 두 트랙을 더한다 */
export const majorTotal = (g: Graduation) =>
  g.conv1[0] === null || g.conv1[1] === null ? null : g.conv1[0] + g.conv1[1];

/** 교양 학점의 합계 */
export const liberalTotal = (g: Graduation) =>
  g.liberal_basic === null || g.liberal_selective === null || g.liberal_free === null
    ? null
    : g.liberal_basic + g.liberal_selective + g.liberal_free;

/** 아직 적지 않은 칸이 있는지 */
export const hasBlank = (g: Graduation) =>
  Object.values(g).some(
    (value) => value === null || (Array.isArray(value) && value.includes(null as never)),
  );

/** 과목이 모두 같은지. 저장했다가 받으면 객체 안의 순서가 달라지므로 칸마다 본다 */
export const sameCourses = (a: LiberalCourse[], b: LiberalCourse[]) =>
  a.length === b.length &&
  a.every((course, i) => {
    const other = b[i];
    return (
      course.name === other.name &&
      course.credits === other.credits &&
      course.bulk === other.bulk &&
      course.alt === other.alt
    );
  });

/** 두 기준이 같은지 */
export const sameGraduation = (a: Graduation, b: Graduation) =>
  (Object.keys(a) as (keyof Graduation)[]).every((key) =>
    key === "courses"
      ? sameCourses(a.courses, b.courses)
      : JSON.stringify(a[key]) === JSON.stringify(b[key]),
  );
