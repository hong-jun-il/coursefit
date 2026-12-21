"use client";

import { motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence } from "@/components/ui/motion";
import type { CurriculumCourse, PlanSpot } from "@/types/admin";
import { cn } from "@/utils/cn";
import { Panel, SearchBox, Segment, TextButton } from "../components/parts";
import { keyOf, mustByDefault, spotName } from "./plan";
import { SpotPicker } from "./SpotPicker";

export const matches = (course: CurriculumCourse, word: string) => {
  const plain = (text: string) => text.toLowerCase().replace(/[\sㆍ·・]/g, "");
  return (
    plain(course.name).includes(plain(word)) ||
    (course.code ?? "").toLowerCase().includes(plain(word))
  );
};

/** 편성된 학기에 최근 열리지 않은 과목의 표시 */
export function ClosedTag({ course }: { course: CurriculumCourse }) {
  const tag = course.tags[course.term - 1];
  return tag && <span className="text-warn font-bold"> · {tag}</span>;
}

/** 학사팀의 편성표에서 아직 놓지 않은 과목. 넣을 학기와 필수·추천을 골라 넣는다 (시안 A2, A2-3). */
export function CourseList({
  courses,
  onAdd,
}: {
  courses: CurriculumCourse[];
  onAdd: (course: CurriculumCourse, spot: PlanSpot, must: boolean) => void;
}) {
  const [word, setWord] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const shown = courses.filter((course) => matches(course, word));
  // 넣은 과목은 목록에서 사라진다. 이어서 넣을 수 있게 다음 과목으로 초점을 옮긴다
  const list = useRef<HTMLUListElement>(null);
  const next = useRef<string | null>(null);
  useEffect(() => {
    if (next.current === null) return;
    const row = list.current?.querySelector(`[data-course="${CSS.escape(next.current)}"]`);
    row?.querySelector("button")?.focus({ preventScroll: true });
    next.current = null;
  }, [courses]);
  return (
    <Panel className="flex flex-col p-4 xl:sticky xl:top-7 xl:max-h-[calc(100dvh-56px)]">
      <div className="flex items-baseline justify-between pb-2.5">
        <h2 className="text-[15px] font-bold">학사팀 교육과정</h2>
        <span className="text-muted text-[13px] tabular-nums">{courses.length}과목</span>
      </div>
      <SearchBox
        label="과목명, 과목코드 검색"
        value={word}
        onChange={setWord}
        soft
        className="h-[38px] flex-none"
      />
      <ul ref={list} className="-mr-2 min-h-0 overflow-y-auto overscroll-contain pt-1.5 pr-2">
        {shown.map((course, i) => {
          const key = keyOf(course);
          const on = open === key;
          return (
            <li key={key} data-course={key} className="border-surface-2 border-t first:border-t-0">
              <div className="flex min-h-[44px] items-center gap-2.5 py-1.5">
                <span className="text-muted w-8 flex-none text-[13px] tabular-nums">
                  {spotName(course)}
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-px">
                  <span className="text-sm leading-[1.3] font-semibold [overflow-wrap:anywhere] break-keep">
                    {course.name}
                  </span>
                  <span className="text-muted text-xs">
                    {course.category}
                    <ClosedTag course={course} />
                  </span>
                </span>
                <TextButton
                  aria-expanded={on}
                  aria-label={`${course.name} 넣기`}
                  onClick={() => setOpen(on ? null : key)}
                  // 누를 수 있는 자리를 넓히면 목록이 옆으로 밀리므로, 여기서는 단추를 그만큼 크게 둔다
                  className={cn(
                    "-mr-2 h-9 rounded-lg px-2 text-[13px] after:hidden",
                    on && "bg-primary-soft",
                  )}
                >
                  넣기
                </TextButton>
              </div>
              <AnimatePresence initial={false}>
                {on && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.2, ease: "easeOut" }}
                    className="overflow-hidden"
                  >
                    <AddForm
                      course={course}
                      onAdd={(spot, must) => {
                        const after = shown[i + 1] ?? shown[i - 1];
                        next.current = after ? keyOf(after) : null;
                        setOpen(null);
                        onAdd(course, spot, must);
                      }}
                    />
                  </motion.div>
                )}
              </AnimatePresence>
            </li>
          );
        })}
        {shown.length === 0 && (
          <li className="text-muted py-8 text-center text-sm">
            {word ? "찾는 과목이 없어요" : "과목을 모두 넣었어요"}
          </li>
        )}
      </ul>
    </Panel>
  );
}

function AddForm({
  course,
  onAdd,
}: {
  course: CurriculumCourse;
  onAdd: (spot: PlanSpot, must: boolean) => void;
}) {
  const [spot, setSpot] = useState<PlanSpot>({ year: course.year, term: course.term });
  const [must, setMust] = useState(mustByDefault(course));
  return (
    <div className="flex flex-col gap-2.5 pb-3.5">
      <SpotPicker value={spot} onChange={setSpot} />
      <Segment
        fill
        tone="light"
        label="필수 여부"
        value={must ? "must" : "advice"}
        options={[
          { value: "advice", label: "추천" },
          { value: "must", label: "필수" },
        ]}
        onChange={(value) => setMust(value === "must")}
      />
      <button
        type="button"
        onClick={() => onAdd(spot, must)}
        className="bg-primary press h-[38px] rounded-[10px] text-sm font-bold text-white"
      >
        넣기
      </button>
    </div>
  );
}
