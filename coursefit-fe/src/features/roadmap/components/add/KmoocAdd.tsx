"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { AddButton } from "@/components/ui";
import { BackIcon, CloseIcon } from "@/components/ui/icons";
import { useDebounced } from "@/hooks/useDebounced";
import { errorMessage } from "@/lib/api";
import { queryKeys } from "@/lib/queryKeys";
import { toast } from "@/stores/toastStore";
import type { KmoocCourse, RoadmapTerm } from "@/types/roadmap";
import { roadmapApi } from "../../api";
import { OptionRow, SearchBox, SectionTitle, StateText } from "./parts";

/** 3i-2 · 3i-3 강좌 담기: K-MOOC 강좌를 찾아 담는다. 찾기 전에는 한성대 강좌를 보여준다. */
export function KmoocAdd({
  roadmapId,
  term,
  title,
  onBack,
  onClose,
}: {
  roadmapId: number;
  term: RoadmapTerm;
  title: string;
  /** 학점 인정 탭으로 돌아간다 */
  onBack: () => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const settled = useDebounced(query.trim());
  const { data, error } = useQuery({
    queryKey: queryKeys.kmooc(roadmapId, term.year, term.term, settled),
    queryFn: () => roadmapApi.kmoocCourses(roadmapId, term, settled),
    placeholderData: keepPreviousData,
  });

  const client = useQueryClient();
  const settle = {
    onSuccess: () => {
      client.invalidateQueries({ queryKey: queryKeys.roadmap });
      client.invalidateQueries({ queryKey: queryKeys.home });
    },
    onError: (e: unknown) => toast(errorMessage(e)),
  };
  const add = useMutation({
    mutationFn: (course: KmoocCourse) => roadmapApi.addKmooc(roadmapId, term, course.id),
    ...settle,
  });
  const remove = useMutation({ mutationFn: roadmapApi.removeItem, ...settle });

  return (
    <>
      <div className="flex h-11 flex-none items-center pr-2 pl-1.5">
        <button
          type="button"
          onClick={onBack}
          aria-label="뒤로"
          className="flex size-11 flex-none items-center justify-center"
        >
          <BackIcon size={22} />
        </button>
        <h2 className="flex-1 text-[17px] font-extrabold tracking-[-0.02em]">{title}</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="닫기"
          className="text-muted flex size-11 items-center justify-center"
        >
          <CloseIcon size={20} />
        </button>
      </div>
      <SearchBox label="강좌 이름, 대학 검색" value={query} onChange={setQuery} />
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-5 pb-[30px]">
        {error ? (
          <p className="text-muted py-4 text-sm">{errorMessage(error)}</p>
        ) : data ? (
          <>
            <SectionTitle>{settled ? "찾은 강좌" : "한성대 강좌"}</SectionTitle>
            {data.courses.length === 0 && (
              <p className="text-muted py-3 text-sm">찾은 강좌가 없어요.</p>
            )}
            <ul className="flex flex-col">
              {data.courses.map((course) => (
                <OptionRow
                  key={course.id}
                  name={course.name}
                  detail={`${course.org} · ${course.credits}학점`}
                  muted={course.state === "elsewhere"}
                >
                  {course.state === "elsewhere" && course.planned_term ? (
                    <StateText>
                      {course.planned_term.year}학년 {course.planned_term.term}학기에 담음
                    </StateText>
                  ) : (
                    <AddButton
                      name={course.name}
                      added={course.state === "added"}
                      disabled={add.isPending || remove.isPending}
                      onClick={() =>
                        course.state === "added" && course.plan_index !== undefined
                          ? remove.mutate({
                              roadmap_id: roadmapId,
                              year: term.year,
                              term: term.term,
                              index: course.plan_index,
                              name: course.name,
                            })
                          : add.mutate(course)
                      }
                    />
                  )}
                </OptionRow>
              ))}
            </ul>
          </>
        ) : null}
      </div>
    </>
  );
}
