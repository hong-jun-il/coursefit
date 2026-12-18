"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { AddButton } from "@/components/ui";
import { useDebounced } from "@/hooks/useDebounced";
import { queryKeys } from "@/lib/queryKeys";
import type { CourseOption, RoadmapTerm } from "@/types/roadmap";
import { credits } from "@/utils/format";
import { roadmapApi } from "../../api";
import { MajorText } from "../MajorBadge";
import { SeniorsTermLink } from "../SeniorsTermLink";
import { OptionRow, SearchBox, SectionTitle, StateText } from "./parts";
import type { AddActions } from "./useAddItem";

function CourseRow({ course, actions }: { course: CourseOption; actions: AddActions }) {
  // "2트랙 · 전기 · 3학점"에서 전기 글자에만 색을 입힌다
  const major = course.major && course.tag.endsWith(course.major) ? course.major : null;
  const detail = (
    <>
      {major ? course.tag.slice(0, -major.length) : course.tag}
      <MajorText major={major} /> · {credits(course.credits)}학점
      {course.missed_term &&
        course.state === "open" &&
        ` · ${course.missed_term.year}학년 ${course.missed_term.term}학기에 못 들음`}
    </>
  );
  if (course.state === "taken") {
    return (
      <OptionRow name={course.name} detail={detail} muted>
        <StateText>이미 들었어요</StateText>
      </OptionRow>
    );
  }
  if (course.state === "elsewhere" && course.planned_term) {
    return (
      <OptionRow name={course.name} detail={detail} muted>
        <StateText>
          {course.planned_term.year}학년 {course.planned_term.term}학기에 담음
        </StateText>
      </OptionRow>
    );
  }
  const index = course.plan_index;
  return (
    <OptionRow name={course.name} detail={detail}>
      <AddButton
        name={course.name}
        added={course.state === "added"}
        disabled={actions.pending}
        onClick={() =>
          course.state === "added" && index !== undefined
            ? actions.remove(index, course.name)
            : actions.add({
                lane: "교과",
                name: course.name,
                code: course.code,
                unit_id: course.unit_id,
              })
        }
      />
    </OptionRow>
  );
}

function CourseList({ courses, actions }: { courses: CourseOption[]; actions: AddActions }) {
  return (
    <ul className="flex flex-col">
      {courses.map((course) => (
        <CourseRow
          key={`${course.unit_id}-${course.code ?? course.name}`}
          course={course}
          actions={actions}
        />
      ))}
    </ul>
  );
}

/** 3a-5 교과: 졸업요건에 부족한 과목과 이 학기에 열리는 과목에서 고르거나, 검색해서 담는다. */
export function CourseTab({
  roadmapId,
  term,
  actions,
}: {
  roadmapId: number;
  term: RoadmapTerm;
  actions: AddActions;
}) {
  const [query, setQuery] = useState("");
  const settled = useDebounced(query.trim());
  const { data } = useQuery({
    queryKey: queryKeys.addOptions(roadmapId, term.year, term.term, "course", settled),
    queryFn: () => roadmapApi.courseOptions(roadmapId, term, settled),
    placeholderData: keepPreviousData,
  });

  return (
    <>
      <SearchBox label="과목명, 과목코드 검색" value={query} onChange={setQuery} />
      <div className="flex flex-col px-5">
        {!data ? null : data.results ? (
          <>
            <SectionTitle>찾은 과목</SectionTitle>
            {data.results.length === 0 ? (
              <p className="text-muted py-3 text-sm">찾은 과목이 없어요.</p>
            ) : (
              <CourseList courses={data.results} actions={actions} />
            )}
          </>
        ) : (
          <>
            {data.lacking && (
              <>
                <SectionTitle
                  aside={
                    <span className="bg-warn-soft text-warn rounded-md px-[7px] py-0.5 text-xs font-bold">
                      {data.lacking.label}
                    </span>
                  }
                >
                  남은 졸업요건 과목
                </SectionTitle>
                <CourseList courses={data.lacking.items} actions={actions} />
              </>
            )}
            {data.offered.length > 0 && (
              <>
                <SectionTitle>이 학기에 열리는 과목</SectionTitle>
                <CourseList courses={data.offered} actions={actions} />
              </>
            )}
          </>
        )}
        <div className="border-surface-2 border-t">
          <SeniorsTermLink term={term} className="min-h-12 text-sm" />
        </div>
      </div>
    </>
  );
}
