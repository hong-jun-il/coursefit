import { timeLine } from "@/features/timetable/components/SectionRows";
import type { DemandSection, OpenedCourse, UnopenedCourse } from "@/types/admin";
import { credits } from "@/utils/format";
import { Panel } from "../components/parts";

/** 종정시의 주야 구분을 풀어 쓴 말. "합"은 주간과 야간 학생이 함께 듣는다 */
const DAY_NIGHT: Record<DemandSection["day_night"], string> = {
  주: "주간",
  야: "야간",
  합: "주·야간",
};

/** 고른 과목의 분반과 학년 (시안 A3의 오른쪽). */
export function CourseDetail({ course }: { course: OpenedCourse | UnopenedCourse }) {
  const opened = "sections" in course ? course : null;
  return (
    <Panel className="flex flex-col px-5 pt-5 pb-3.5">
      <h2 className="text-[19px] leading-[1.3] font-extrabold tracking-[-0.02em] break-keep">
        {course.name}
      </h2>
      <span className="text-muted pt-1 text-[13.5px] tabular-nums">
        {[course.code, course.category, `${credits(course.credits)}학점`]
          .filter(Boolean)
          .join(" · ")}
      </span>
      <dl className="grid grid-cols-2 gap-2 pt-4">
        {opened && <Count name="장바구니 인원" value={opened.picked} />}
        <Count name="로드맵 인원" value={course.planned} />
      </dl>
      {opened && (
        <>
          <h3 className="text-muted pt-[18px] pb-1.5 text-[13px] font-bold">분반</h3>
          <ul>
            {opened.sections.map((section) => (
              <li
                key={section.section}
                className="border-surface-2 flex min-h-[51px] items-center justify-between gap-3 border-t py-2"
              >
                <span className="flex min-w-0 flex-col gap-[3px]">
                  <span className="text-[14.5px] font-bold">
                    {section.section}분반{" "}
                    <span className="text-body text-[13px] font-semibold">
                      {DAY_NIGHT[section.day_night]}
                    </span>
                  </span>
                  {section.times.map(timeLine).map((line) => (
                    <span key={line} className="text-muted text-[13px] tabular-nums">
                      {line}
                    </span>
                  ))}
                </span>
                <span className="text-[15px] font-extrabold tabular-nums">{section.count}명</span>
              </li>
            ))}
          </ul>
        </>
      )}
      {course.years.length > 0 && (
        <>
          <h3 className="text-muted pt-[18px] pb-1.5 text-[13px] font-bold">학년</h3>
          <ul>
            {course.years.map((row) => (
              <li
                key={row.year}
                className="border-surface-2 flex min-h-[42px] items-center justify-between border-t"
              >
                <span className="text-[14.5px] font-semibold">{row.year}학년</span>
                <span className="text-[15px] font-extrabold tabular-nums">
                  {row.count.toLocaleString()}명
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </Panel>
  );
}

function Count({ name, value }: { name: string; value: number }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-muted text-[13.5px]">{name}</dt>
      <dd className="text-[22px] font-extrabold tracking-[-0.02em] tabular-nums">
        {value.toLocaleString()}
        <span className="text-body text-sm font-semibold tracking-normal">명</span>
      </dd>
    </div>
  );
}
