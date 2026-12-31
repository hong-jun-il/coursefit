import type { AnalysisView, TakenCourse } from "@/types/onboarding";
import { cn } from "@/utils/cn";
import { credits } from "@/utils/format";

function CourseRow({ course }: { course: TakenCourse }) {
  const major = course.tag !== null;
  return (
    <li className="border-surface-2 flex min-h-12 items-center gap-3 border-t py-2 text-[15px]">
      <span
        className={cn(
          "min-w-0 flex-1 leading-[1.3] break-keep",
          major ? "text-ink font-bold" : "text-body font-medium",
        )}
      >
        {course.name}
      </span>
      {major && (
        <span className="text-primary-strong flex-none text-[13.5px] font-bold">{course.tag}</span>
      )}
      <span
        className={cn(
          "min-w-6 flex-none text-right font-bold",
          major ? "text-primary-strong" : "text-body",
        )}
      >
        {course.state === "in_progress" ? "이수 중" : course.grade}
      </span>
    </li>
  );
}

/** 데스크톱의 이수내역: 들은 과목을 학기별로 나누고, 트랙 추천에 쓰는 전공 과목을 파랗게 적는다. */
export function TakenBoard({ terms }: { terms: NonNullable<AnalysisView["terms"]> }) {
  return (
    <div className="grid grid-cols-2 gap-y-8">
      {terms.map(({ year, term, credits: sum, courses }) => (
        <section
          key={`${year}-${term}`}
          className="border-line flex min-w-0 flex-col gap-3.5 only:col-span-2 only:pr-0 odd:pr-8 even:border-l even:pl-8"
        >
          <div className="flex items-baseline gap-2">
            <h2 className="text-lg font-bold">
              {year}학년 {term}학기
            </h2>
            <span className="text-muted text-[14.5px] font-semibold">
              {courses.length}과목 · {credits(sum)}학점
            </span>
          </div>
          <ul className="grid grid-cols-[repeat(auto-fit,minmax(210px,1fr))] gap-x-7">
            {courses.map((course, i) => (
              <CourseRow key={`${course.name}-${i}`} course={course} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
