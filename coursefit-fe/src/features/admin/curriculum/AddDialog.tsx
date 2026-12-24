"use client";

import { useState } from "react";
import type { CurriculumCourse, PlanSpot } from "@/types/admin";
import { cn } from "@/utils/cn";
import { CheckIcon } from "../components/icons";
import { Modal, ModalButtons } from "../components/Modal";
import { SearchBox, Segment } from "../components/parts";
import { ClosedTag, matches } from "./CourseList";
import { keyOf, sameSpot, spotName } from "./plan";

/** 한 학기에 여러 과목을 한 번에 넣는다 (시안 A2-2). 그 학기에 편성된 과목을 위에 둔다. */
export function AddDialog({
  spot,
  courses,
  onAdd,
  onClose,
}: {
  spot: PlanSpot;
  courses: CurriculumCourse[];
  onAdd: (courses: CurriculumCourse[], must: boolean) => void;
  onClose: () => void;
}) {
  const [word, setWord] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [must, setMust] = useState(false);
  const sorted = [
    ...courses.filter((c) => sameSpot(c, spot)),
    ...courses.filter((c) => !sameSpot(c, spot)),
  ];
  const shown = sorted.filter((c) => matches(c, word));
  return (
    <Modal title={`${spot.year}학년 ${spot.term}학기에 넣기`} width={500} onClose={onClose}>
      <SearchBox
        data-autofocus
        label="과목명, 과목코드 검색"
        value={word}
        onChange={setWord}
        soft
        className="h-12"
      />
      <ul className="-mr-3 h-[290px] overflow-y-auto overscroll-contain py-2 pr-3">
        {shown.map((course) => {
          const key = keyOf(course);
          const on = picked.includes(key);
          return (
            <li key={key} className="border-surface-2 border-t first:border-t-0">
              <label className="flex min-h-14 cursor-pointer items-center gap-3 py-2">
                <input
                  type="checkbox"
                  checked={on}
                  onChange={() =>
                    setPicked(on ? picked.filter((other) => other !== key) : [...picked, key])
                  }
                  className="peer sr-only"
                />
                <span
                  aria-hidden="true"
                  className={cn(
                    "peer-focus-visible:outline-primary flex size-5 flex-none items-center justify-center rounded-md border-2 transition-colors duration-150 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2",
                    on ? "border-primary bg-primary text-white" : "border-line-strong bg-white",
                  )}
                >
                  {on && <CheckIcon className="size-3.5" />}
                </span>
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-[15px] font-bold break-keep">{course.name}</span>
                  <span className="text-muted text-[13px] tabular-nums">
                    {[course.code, course.category, `편성 ${spotName(course)}`]
                      .filter(Boolean)
                      .join(" · ")}
                    <ClosedTag course={course} />
                  </span>
                </span>
              </label>
            </li>
          );
        })}
        {shown.length === 0 && (
          <li className="text-muted py-16 text-center text-[15px]">
            {word ? "찾는 과목이 없어요" : "과목을 모두 넣었어요"}
          </li>
        )}
      </ul>
      <div className="pt-2">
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
      </div>
      <ModalButtons
        confirm={picked.length > 0 ? `${picked.length}과목 넣기` : "넣기"}
        disabled={picked.length === 0}
        onConfirm={() =>
          onAdd(
            sorted.filter((c) => picked.includes(keyOf(c))),
            must,
          )
        }
        onCancel={onClose}
      />
    </Modal>
  );
}
