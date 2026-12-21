"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { errorMessage } from "@/lib/api";
import { queryKeys } from "@/lib/queryKeys";
import { toast } from "@/stores/toastStore";
import type { CurriculumView, PlanItem, PlanPreview, PlanSpot } from "@/types/admin";
import { cn } from "@/utils/cn";
import { adminApi } from "../api";
import { HistoryDrawer } from "../components/HistoryDrawer";
import { Ask, Facts } from "../components/Modal";
import { HeadActions, HeadButton, Panel } from "../components/parts";
import { useDragLists, type Spot } from "../components/useDragLists";
import { useUnsaved } from "../components/useUnsaved";
import { peopleLabel } from "../format";
import { AddDialog } from "./AddDialog";
import { CourseCard, FloatingCard } from "./CourseCard";
import { CourseList } from "./CourseList";
import {
  HALVES,
  inOrder,
  keyOf,
  move,
  place,
  samePlan,
  sameSpot,
  spotName,
  toSpot,
  withCourse,
  YEARS,
} from "./plan";

/** 학년마다 한 기둥, 그 안에 두 학기. 고친 것은 저장을 누를 때까지 이 화면에만 있다. */
export function PlanBoard({ view }: { view: CurriculumView }) {
  const { unit, cohort } = view;
  const client = useQueryClient();
  const key = queryKeys.adminCurriculum(unit.id, cohort);
  /** 고치기 시작한 값. 고치는 동안에는 새 값을 받아도 바꾸지 않는다 */
  const [base, setBase] = useState(view);
  const [items, setItems] = useState(view.items);
  const [adding, setAdding] = useState<PlanSpot | null>(null);
  const [preview, setPreview] = useState<PlanPreview | null>(null);
  const [history, setHistory] = useState(false);

  const dirty = !samePlan(items, base.items);
  const start = (from: CurriculumView) => {
    setBase(from);
    setItems(from.items);
  };
  if (!dirty && base !== view) start(view); // 고친 것이 없으면 새로 받은 값을 따른다
  const leaving = useUnsaved(dirty, () => start(view));
  const {
    drag,
    start: grab,
    moved,
  } = useDragLists((id, to: Spot) => setItems((now) => move(now, id, toSpot(to.list), to.index)));

  const courses = new Map(view.courses.map((course) => [keyOf(course), course]));
  const placed = items.map((item) => withCourse(item, courses));
  const keys = new Set(items.map(keyOf));
  const left = view.courses.filter((course) => !keys.has(keyOf(course)));

  /** 저장하거나 되돌린 뒤, 새로 받은 값에서 다시 시작한다 */
  const restart = () => {
    const fresh = client.getQueryData<CurriculumView>(key);
    if (fresh) start(fresh);
    return fresh;
  };
  const undo = useMutation({
    mutationFn: (to: { version: number; items: PlanItem[] }) =>
      adminApi.saveCurriculum(unit.id, cohort, to.version, to.items),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: key });
      restart();
      toast("되돌렸어요");
    },
    onError: (error) => toast(errorMessage(error)),
  });
  const save = useMutation({
    mutationFn: () => adminApi.saveCurriculum(unit.id, cohort, base.version, inOrder(items)),
    onSuccess: async () => {
      const before = base.items;
      setPreview(null);
      await client.invalidateQueries({ queryKey: key });
      const fresh = restart();
      toast(
        "저장했어요",
        fresh && {
          label: "되돌리기",
          onClick: () => undo.mutate({ version: fresh.version, items: before }),
        },
      );
    },
    onError: (error) => {
      setPreview(null);
      toast(errorMessage(error));
    },
  });
  const ask = useMutation({
    mutationFn: () => adminApi.previewCurriculum(unit.id, cohort, inOrder(items)),
    onSuccess: setPreview,
    onError: (error) => toast(errorMessage(error)),
  });
  const busy = ask.isPending || save.isPending;
  const held = drag && placed.find((course) => keyOf(course) === drag.id);
  /** 편성표에서 빠진 과목은 저장할 수 없으므로 옮겨 오지 않는다 */
  const fill = (from: PlanItem[]) => setItems(from.filter((item) => courses.has(keyOf(item))));

  // 옮기거나 뺀 카드는 그 자리에서 사라진다. 초점이 갈 곳을 적어 두었다가 다시 그린 뒤에 옮긴다
  const board = useRef<HTMLDivElement>(null);
  const focusAt = useRef<string | null>(null);
  useEffect(() => {
    if (focusAt.current === null) return;
    board.current?.querySelector<HTMLElement>(focusAt.current)?.focus();
    focusAt.current = null;
  }, [items]);

  return (
    <>
      <HeadActions>
        <HeadButton onClick={() => setHistory(true)}>변경 이력</HeadButton>
        {/* 저장하고 나면 꺼지는데, disabled로 끄면 초점을 잃는다 */}
        <HeadButton
          tone="primary"
          aria-disabled={!dirty || busy}
          onClick={() => dirty && !busy && ask.mutate()}
        >
          {dirty || items.length === 0 ? "저장" : "저장됨"}
        </HeadButton>
      </HeadActions>
      {items.length === 0 && (
        <Panel className="flex min-h-[70px] flex-wrap items-center justify-between gap-3 px-5 py-3.5">
          <span className="text-[15px] font-bold">넣은 과목이 없어요</span>
          <span className="flex flex-wrap gap-2">
            {view.before && (
              <button
                type="button"
                onClick={() => view.before && fill(view.before.items)}
                className="bg-surface press h-[42px] rounded-[10px] px-4 text-sm font-bold"
              >
                {view.before.cohort}학년도 과목 복사
              </button>
            )}
            <button
              type="button"
              onClick={() => fill(view.by_curriculum)}
              className="bg-primary press h-[42px] rounded-[10px] px-4 text-sm font-bold text-white"
            >
              편성대로 채우기
            </button>
          </span>
        </Panel>
      )}
      <div
        ref={board}
        inert={busy}
        className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_240px]"
      >
        <div className="grid items-start gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {YEARS.map((year) => (
            <Panel key={year} className="flex min-w-0 flex-col gap-3 px-3 pt-3.5 pb-3">
              <h2 className="px-0.5 text-base font-extrabold">{year}학년</h2>
              {HALVES.map((term) => {
                const spot = { year, term };
                const name = spotName(spot);
                const here = placed.filter((course) => sameSpot(course, spot));
                const over = drag?.to?.list === name;
                /** 끌고 있는 것을 뺀 목록에서의 자리. 놓일 곳에 줄을 긋는다 */
                const others = here.filter((course) => keyOf(course) !== drag?.id);
                return (
                  <section
                    key={term}
                    aria-label={`${year}학년 ${term}학기`}
                    data-drop-list={name}
                    className={cn(
                      "-mx-1.5 flex flex-col gap-1.5 rounded-xl px-1.5 py-1.5 transition-colors duration-150",
                      over && "bg-primary-soft",
                    )}
                  >
                    <div className="flex items-baseline justify-between px-0.5">
                      <h3 className="text-[13.5px] font-bold">{term}학기</h3>
                      <span className="text-muted text-[12.5px] tabular-nums">
                        {here.reduce((sum, course) => sum + course.credits, 0)}학점
                      </span>
                    </div>
                    {here.map((course) => {
                      const id = keyOf(course);
                      const marked = over && others[drag.to?.index ?? -1] === course;
                      return (
                        <div key={id} className="relative">
                          {marked && <DropLine />}
                          <CourseCard
                            course={course}
                            held={drag?.id === id}
                            moved={moved}
                            onGrab={grab(id)}
                            onMust={(must) =>
                              setItems(items.map((i) => (keyOf(i) === id ? { ...i, must } : i)))
                            }
                            onMove={(to) => {
                              focusAt.current = `[data-drag-id="${CSS.escape(id)}"] button`;
                              setItems(move(items, id, to, Infinity));
                            }}
                            onRemove={() => {
                              focusAt.current = `[data-drop-list="${name}"] [data-add]`;
                              setItems(items.filter((i) => keyOf(i) !== id));
                            }}
                          />
                        </div>
                      );
                    })}
                    <div className="relative">
                      {over && drag.to?.index === others.length && <DropLine />}
                      <button
                        type="button"
                        data-add
                        onClick={() => setAdding(spot)}
                        aria-label={`${year}학년 ${term}학기에 넣기`}
                        className="border-line-strong text-primary-strong hover:bg-surface/70 press flex h-9 w-full items-center justify-center rounded-[10px] border-[1.5px] border-dashed text-[13px] font-bold"
                      >
                        + 넣기
                      </button>
                    </div>
                  </section>
                );
              })}
            </Panel>
          ))}
        </div>
        <CourseList
          courses={left}
          onAdd={(course, spot, must) => setItems([...items, place(course, spot, must)])}
        />
      </div>
      {drag && held && <FloatingCard course={held} {...drag} />}
      <AnimatePresence>
        {adding && (
          <AddDialog
            key="add"
            spot={adding}
            courses={left}
            onAdd={(picked, must) => {
              setItems([...items, ...picked.map((course) => place(course, adding, must))]);
              setAdding(null);
            }}
            onClose={() => setAdding(null)}
          />
        )}
        {preview && (
          <Ask
            key="save"
            title="저장할까요?"
            confirm="저장"
            pending={save.isPending}
            onConfirm={() => save.mutate()}
            onClose={() => setPreview(null)}
          >
            <div className="flex flex-col gap-4">
              <dl className="bg-surface max-h-[320px] overflow-y-auto overscroll-contain rounded-[14px] px-3.5 py-1">
                {preview.changes.map((change) => (
                  <div
                    key={`${change.name} ${change.note}`}
                    className="border-line flex min-h-11 items-center justify-between gap-4 border-t py-2 text-[14.5px] first:border-t-0"
                  >
                    <dt className="font-bold break-keep">{change.name}</dt>
                    <dd className="text-body flex-none tabular-nums">{change.note}</dd>
                  </div>
                ))}
              </dl>
              <Facts
                rows={[
                  { name: "대상", value: `${cohort}학번 ${unit.name}` },
                  { name: "학생", value: peopleLabel(preview.students) },
                ]}
              />
            </div>
          </Ask>
        )}
        {history && (
          <HistoryDrawer
            key="history"
            of={key}
            load={() => adminApi.curriculumHistory(unit.id, cohort)}
            restore={(item) => adminApi.restoreCurriculum(unit.id, cohort, base.version, item.id)}
            onRestored={restart}
            onClose={() => setHistory(false)}
          />
        )}
      </AnimatePresence>
      {leaving}
    </>
  );
}

/** 놓일 자리에 긋는 파란 줄. 자리를 차지하지 않아 카드들이 밀리지 않는다. */
function DropLine() {
  return (
    <span
      aria-hidden="true"
      className="bg-primary absolute inset-x-0 -top-[4.5px] z-10 h-[3px] rounded-full"
    />
  );
}
