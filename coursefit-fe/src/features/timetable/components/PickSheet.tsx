"use client";

import { useQuery, type QueryKey } from "@tanstack/react-query";
import { useState } from "react";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { queryKeys } from "@/lib/queryKeys";
import type { FoundSection, LectureQuery, TimetableSection } from "@/types/timetable";
import { timetableApi } from "../api";
import { useTimetableEdit } from "../useTimetableEdit";
import { SectionRows } from "./SectionRows";

/**
 * 한 과목의 분반 목록을 받는 요청. 시간표의 칸을 누르면 이것을 먼저 받아 두고 시트를 연다.
 * 시트가 뜬 뒤에 받으면 올라오는 도중에 높이가 바뀐다.
 */
export function pickQuery(term: string, code: string) {
  const query: LectureQuery = { q: code, track: null, grades: [], groups: [] };
  return {
    queryKey: queryKeys.timetableLectures(term, `pick-${code}`),
    queryFn: () => timetableApi.lectures(term, query, 0),
  };
}

/** 5f 분반 고르기: 시간표의 과목 칸을 누르면 올라온다. 다른 분반으로 바꾸거나 시간표에서 뺀다. */
export function PickSheet({
  term,
  viewKey,
  section,
  onClose,
}: {
  term: string;
  viewKey: QueryKey;
  /** 누른 과목의, 지금 담겨 있는 분반 */
  section: TimetableSection;
  onClose: () => void;
}) {
  const { data } = useQuery(pickQuery(term, section.code));
  const course = data?.courses.find((found) => found.code === section.code);
  // 분반 목록을 받지 못했을 때는 지금 담은 분반 한 줄만 보여준다
  const mine: FoundSection = {
    id: section.id,
    section: section.section,
    professor: section.professor,
    times: section.times,
    method: section.method,
    night: false,
    locked: false,
    clash: null,
    taken: true,
  };
  const [selected, setSelected] = useState(section.id);
  const { add, remove, busy } = useTimetableEdit(viewKey, term);
  const picked = course?.sections.find((found) => found.id === selected);
  const same = selected === section.id;

  return (
    <BottomSheet label={`${section.name} 분반 고르기`} onClose={onClose}>
      <div className="flex items-center gap-2 pt-1.5">
        <h2 className="min-w-0 text-lg font-extrabold tracking-[-0.02em] break-keep">
          {section.name}
        </h2>
        {course && (
          <span className="text-muted flex-none text-[13px]">분반 {course.sections.length}개</span>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={() => remove.mutate(section.id, { onSuccess: onClose })}
          className="text-danger -my-2 ml-auto flex h-11 flex-none items-center px-1 text-sm font-bold transition-opacity duration-150 active:opacity-60"
        >
          빼기
        </button>
      </div>
      <div className="-mx-2">
        <SectionRows
          name={section.name}
          sections={course?.sections ?? [mine]}
          selected={selected}
          onSelect={(found) => setSelected(found.id)}
        />
      </div>
      <div className="flex gap-2 pt-1">
        <button
          type="button"
          onClick={onClose}
          className="press bg-surface h-14 w-[104px] flex-none rounded-2xl text-[15px] font-bold"
        >
          취소
        </button>
        <button
          type="button"
          disabled={same || !picked || busy}
          onClick={() => add.mutate(selected, { onSuccess: onClose })}
          className="press bg-primary disabled:bg-surface-2 disabled:text-muted h-14 flex-1 rounded-2xl text-[15.5px] font-bold text-white"
        >
          {same || !picked ? `${section.section}분반 듣는 중` : `${picked.section}분반으로 바꾸기`}
        </button>
      </div>
    </BottomSheet>
  );
}
