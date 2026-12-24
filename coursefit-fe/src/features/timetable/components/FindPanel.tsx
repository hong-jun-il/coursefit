"use client";

import { keepPreviousData, useInfiniteQuery, type QueryKey } from "@tanstack/react-query";
import { motion } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Chevron } from "@/components/ui/Chevron";
import { CloseIcon } from "@/components/ui/icons";
import { LoadError } from "@/components/ui/LoadError";
import { AnimatePresence } from "@/components/ui/motion";
import { Spinner } from "@/components/ui";
import { useDebounced } from "@/hooks/useDebounced";
import { queryKeys } from "@/lib/queryKeys";
import type { FoundCourse, FoundSection, LectureFilters, LectureQuery } from "@/types/timetable";
import { cn } from "@/utils/cn";
import { withGwa } from "@/utils/korean";
import { timetableApi } from "../api";
import { useTimetableEdit } from "../useTimetableEdit";
import { CrossDialog } from "./CrossDialog";
import { SectionRows } from "./SectionRows";
import type { Block } from "./WeekGrid";

const DAY_NAMES = ["월", "화", "수", "목", "금", "토", "일"];
const GRADES = [1, 2, 3, 4];

type Panel = "track" | "grade" | "group";

function metaOf(course: FoundCourse): string {
  const grade = course.grade === 0 ? "전학년" : `${course.grade}학년`;
  return `${grade} · ${course.category} · ${course.credits}학점 · ${course.code}`;
}

/** 펼쳤을 때 먼저 골라 둘 분반: 담은 분반, 없으면 고를 수 있는 첫 분반. */
function firstPick(course: FoundCourse): FoundSection | null {
  return (
    course.sections.find((section) => section.taken) ??
    course.sections.find((section) => !section.cross && !section.clash) ??
    null
  );
}

function previewOf(course: FoundCourse, section: FoundSection | null): Block[] {
  if (!section || section.taken) return [];
  return section.times.map((time) => ({
    key: `preview-${section.id}-${time.day}-${time.start}`,
    name: `${course.name} ${section.section}`,
    sub: time.place,
    prof: section.professor,
    day: time.day,
    start: time.start,
    end: time.end,
  }));
}

/**
 * 강의 찾기의 내용: 검색, 필터, 과목 목록 (시안 5e, 8e).
 * 휴대폰에서는 아래에서 올라오는 시트(FindSheet)에, 데스크톱에서는 시간표 옆 칸에 들어간다.
 * 과목을 누르면 분반이 펼쳐지고, 고른 분반은 시간표에 점선으로 미리 보인다.
 */
export function FindPanel({
  term,
  viewKey,
  titled = false,
  onPreview,
  onRaise,
  onClose,
}: {
  term: string;
  viewKey: QueryKey;
  /** 제목 줄(이름, 과목 수, 닫기)을 함께 그릴지. 데스크톱의 옆 칸에서 쓴다 */
  titled?: boolean;
  onPreview: (blocks: Block[]) => void;
  /** 검색하거나 필터를 열 때. 접혀 있던 시트를 다시 올린다 */
  onRaise?: () => void;
  onClose: () => void;
}) {
  const [text, setText] = useState("");
  const q = useDebounced(text.trim());
  const [track, setTrack] = useState<string | null>(null);
  const [grades, setGrades] = useState<number[]>([]);
  const [groups, setGroups] = useState<string[]>([]);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [open, setOpen] = useState<{ code: string; section: number | null } | null>(null);
  // 주야가 다른 분반을 담으려 할 때 뜨는 확인 창
  const [asking, setAsking] = useState<FoundSection | null>(null);

  const query: LectureQuery = { q, track, grades, groups };
  const lectures = useInfiniteQuery({
    queryKey: queryKeys.timetableLectures(term, JSON.stringify(query)),
    queryFn: ({ pageParam }) => timetableApi.lectures(term, query, pageParam),
    initialPageParam: 0,
    getNextPageParam: (last) => last.next ?? undefined,
    placeholderData: keepPreviousData,
  });
  const { add, remove, busy } = useTimetableEdit(viewKey, term);
  const courses = lectures.data?.pages.flatMap((page) => page.courses) ?? [];
  const filters = lectures.data?.pages[0]?.filters;
  const total = lectures.data?.pages[0]?.total;

  // 목록 끝이 보이면 다음 과목들을 받는다
  const list = useRef<HTMLDivElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = lectures;
  useEffect(() => {
    if (!end.current || !hasNextPage) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !isFetchingNextPage) fetchNextPage();
      },
      { root: list.current, rootMargin: "200px" },
    );
    observer.observe(end.current);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      // 필터 창이 열려 있으면 그것부터 닫는다
      if (panel) setPanel(null);
      else onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, panel]);

  const toggle = (course: FoundCourse) => {
    if (open?.code === course.code) {
      setOpen(null);
      onPreview([]);
      return;
    }
    const pick = firstPick(course);
    setOpen({ code: course.code, section: pick?.id ?? null });
    onPreview(previewOf(course, pick));
  };
  const select = (course: FoundCourse, section: FoundSection) => {
    setOpen({ code: course.code, section: section.id });
    onPreview(previewOf(course, section));
  };
  const showPanel = (next: Panel) => {
    setPanel(panel === next ? null : next);
    onRaise?.();
  };

  const trackName = filters?.tracks.find((t) => t.id === track)?.name;
  const chips: { id: Panel; label: string; on: boolean }[] = [
    { id: "track", label: trackName ?? "트랙", on: track !== null },
    {
      id: "grade",
      label: grades.length > 0 ? `${[...grades].sort().join("·")}학년` : "학년",
      on: grades.length > 0,
    },
    {
      id: "group",
      label: groups.length > 1 ? `${groups[0]} 외 ${groups.length - 1}` : (groups[0] ?? "구분"),
      on: groups.length > 0,
    },
  ];

  return (
    <>
      {titled && (
        <div className="flex flex-none items-center gap-3 pr-2 pb-3.5 pl-4">
          <h2 className="text-[17px] font-extrabold tracking-[-0.02em]">강의 찾기</h2>
          {total !== undefined && (
            <span className="text-muted text-[13.5px] font-bold tabular-nums">{total}개</span>
          )}
          <button
            type="button"
            aria-label="강의 찾기 닫기"
            onClick={onClose}
            className="text-muted hover:bg-surface -my-2 ml-auto flex size-10 flex-none items-center justify-center rounded-full transition-colors duration-200"
          >
            <CloseIcon size={20} />
          </button>
        </div>
      )}
      {/* 필터 창이 이 안에서 칩 바로 아래에 뜬다 */}
      <div className="relative flex min-h-0 flex-1 flex-col">
        <div className="flex-none px-4">
          <input
            type="search"
            aria-label="강의 검색"
            placeholder="과목명, 교수명, 과목코드"
            value={text}
            onChange={(event) => setText(event.target.value)}
            onFocus={onRaise}
            className="bg-surface placeholder:text-muted focus:ring-primary/35 h-11 w-full rounded-xl px-3.5 text-base ring-2 ring-transparent transition-shadow duration-200 outline-none"
          />
        </div>
        <div
          role="group"
          aria-label="필터"
          className="flex flex-none [scrollbar-width:none] gap-1.5 overflow-x-auto pt-2.5 pr-2.5 pb-1.5 pl-4"
        >
          {chips.map((chip) => (
            <button
              key={chip.id}
              type="button"
              aria-haspopup="dialog"
              aria-expanded={panel === chip.id}
              onClick={() => showPanel(chip.id)}
              className={cn(
                "press flex h-8 flex-none items-center gap-1 rounded-[10px] border-[1.5px] pr-2 pl-[11px] text-[12.5px] font-bold whitespace-nowrap",
                chip.on
                  ? "border-primary bg-primary-soft text-primary-strong"
                  : "border-line-strong text-body bg-white",
              )}
            >
              {chip.label}
              <Chevron
                size={12}
                className={cn(
                  "transition-transform duration-200",
                  panel === chip.id && "rotate-180",
                )}
              />
            </button>
          ))}
        </div>
        <div
          ref={list}
          className={cn(
            "mx-2 flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain pb-4 transition-opacity duration-200",
            lectures.isPlaceholderData && "opacity-50",
          )}
        >
          {lectures.error && !lectures.data && <LoadError error={lectures.error} />}
          {!lectures.data && !lectures.error && <Spinner />}
          {courses.map((course, index) => {
            const isOpen = open?.code === course.code;
            const picked = isOpen
              ? (course.sections.find((section) => section.id === open.section) ?? null)
              : null;
            return (
              <div key={course.code} className={cn(index > 0 && "border-surface-2 border-t")}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => toggle(course)}
                  className="hover:bg-surface/70 flex min-h-[60px] w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left transition-colors duration-200"
                >
                  <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
                    <span className="text-[15.5px] font-bold break-keep">{course.name}</span>
                    <span className="text-muted text-[12.5px]">{metaOf(course)}</span>
                    {course.clash && (
                      <span className="text-danger text-[12.5px] font-semibold">
                        {DAY_NAMES[course.clash.day]}요일 {withGwa(course.clash.name)} 겹쳐요
                      </span>
                    )}
                  </span>
                  <span
                    className={cn(
                      "flex flex-none items-center gap-1 text-[13px] font-semibold transition-colors duration-200",
                      course.taken ? "text-primary-strong" : "text-muted",
                    )}
                  >
                    {course.taken ? `${course.taken}분반 담음` : `분반 ${course.sections.length}개`}
                    <Chevron
                      size={16}
                      className={cn("transition-transform duration-200", isOpen && "rotate-180")}
                    />
                  </span>
                </button>
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      key="sections"
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0, transition: { duration: 0.15 } }}
                      transition={{ duration: 0.22, ease: "easeOut" }}
                      // 다 펼쳐지면, 목록 아래로 넘친 분반이 보이도록 조금 올린다
                      onAnimationComplete={(definition) => {
                        if (typeof definition !== "object" || !("height" in definition)) return;
                        if (definition.height !== "auto") return;
                        const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
                        list.current
                          ?.querySelector(`[data-course="${course.code}"]`)
                          ?.scrollIntoView({
                            block: "nearest",
                            behavior: still ? "auto" : "smooth",
                          });
                      }}
                      data-course={course.code}
                      className="overflow-hidden"
                    >
                      <div className="pb-3">
                        <SectionRows
                          name={course.name}
                          sections={course.sections}
                          selected={open.section}
                          onSelect={(section) => select(course, section)}
                        />
                        <div className="flex gap-1.5 px-3 pt-2">
                          {picked?.taken ? (
                            <PillButton
                              quiet
                              disabled={busy}
                              onClick={() => remove.mutate(picked.id)}
                            >
                              빼기
                            </PillButton>
                          ) : (
                            <PillButton
                              disabled={!picked || busy}
                              onClick={() => {
                                if (!picked) return;
                                if (picked.cross) setAsking(picked);
                                else add.mutate(picked.id, { onSuccess: () => onPreview([]) });
                              }}
                            >
                              {course.taken && picked ? `${picked.section}분반으로 바꾸기` : "담기"}
                            </PillButton>
                          )}
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
          {lectures.data && courses.length === 0 && (
            <p className="text-muted py-[72px] text-center text-[15px]">찾는 강의가 없어요</p>
          )}
          <div ref={end} aria-hidden="true" className="h-px flex-none" />
        </div>
        <AnimatePresence>
          {panel && filters && (
            <FilterPanel
              key={panel}
              panel={panel}
              filters={filters}
              track={track}
              grades={grades}
              groups={groups}
              onTrack={(next) => {
                setTrack(next);
                setPanel(null);
              }}
              onGrades={(next) => {
                setGrades(next);
                setPanel(null);
              }}
              onGroups={(next) => {
                setGroups(next);
                setPanel(null);
              }}
              onClose={() => setPanel(null)}
            />
          )}
        </AnimatePresence>
      </div>
      <AnimatePresence>
        {asking?.cross && (
          <CrossDialog
            key="cross"
            cross={asking.cross}
            pending={busy}
            onConfirm={() =>
              add.mutate(asking.id, {
                onSuccess: () => {
                  setAsking(null);
                  onPreview([]);
                },
              })
            }
            onClose={() => setAsking(null)}
          />
        )}
      </AnimatePresence>
    </>
  );
}

function PillButton({
  quiet = false,
  disabled,
  onClick,
  children,
}: {
  quiet?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "press flex h-9 items-center rounded-full px-4 text-[13.5px] font-bold",
        quiet ? "bg-surface text-body" : "bg-primary disabled:bg-line-strong text-white",
      )}
    >
      {children}
    </button>
  );
}

const optionRow = "flex min-h-11 w-full items-center gap-2.5 rounded-[10px] px-3 text-left";

function Box({ on, round = false }: { on: boolean; round?: boolean }) {
  if (round) {
    return (
      <span
        aria-hidden="true"
        className={cn(
          "size-5 flex-none rounded-full bg-white",
          on ? "border-primary border-[6px]" : "border-line-strong border-2",
        )}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex size-5 flex-none items-center justify-center rounded-md text-white",
        on ? "bg-primary" : "border-line-strong border-2 bg-white",
      )}
    >
      {on && (
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M5 12.5l4.5 4.5L19 7.5"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}
    </span>
  );
}

/** 필터 칩을 누르면 칩 아래에 뜨는 고르기 창. 트랙은 하나만, 학년과 구분은 여러 개를 골라 "적용"한다. */
function FilterPanel({
  panel,
  filters,
  track,
  grades,
  groups,
  onTrack,
  onGrades,
  onGroups,
  onClose,
}: {
  panel: Panel;
  filters: LectureFilters;
  track: string | null;
  grades: number[];
  groups: string[];
  onTrack: (track: string | null) => void;
  onGrades: (grades: number[]) => void;
  onGroups: (groups: string[]) => void;
  onClose: () => void;
}) {
  // 여러 개를 고르는 창은 "적용"을 누를 때까지 따로 들고 있는다
  const [draft, setDraft] = useState<(number | string)[]>(panel === "grade" ? grades : groups);
  const flip = (value: number | string) =>
    setDraft((list) =>
      list.includes(value) ? list.filter((item) => item !== value) : [...list, value],
    );
  // 트랙 창의 검색어. 띄어쓰기와 대소문자는 가리지 않는다
  const [word, setWord] = useState("");
  const key = word.replace(/\s/g, "").toLowerCase();
  const shownTracks = key
    ? filters.tracks.filter((t) => t.name.replace(/\s/g, "").toLowerCase().includes(key))
    : filters.tracks;
  const options: { value: number | string; label: string }[] =
    panel === "grade"
      ? GRADES.map((grade) => ({ value: grade, label: `${grade}학년` }))
      : filters.groups.map((group) => ({ value: group, label: group }));

  return (
    <>
      <button
        type="button"
        tabIndex={-1}
        aria-label="필터 닫기"
        onClick={onClose}
        className="absolute inset-0 z-10 cursor-default"
      />
      <motion.div
        role="dialog"
        aria-label={panel === "track" ? "트랙" : panel === "grade" ? "학년" : "구분"}
        initial={{ opacity: 0, scale: 0.96, y: -4 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, transition: { duration: 0.1 } }}
        transition={{ duration: 0.15, ease: "easeOut" }}
        className={cn(
          "border-line absolute top-[98px] left-4 z-20 flex max-h-[calc(100%-114px)] origin-top-left flex-col overflow-y-auto overscroll-contain rounded-[14px] border bg-white p-1.5 shadow-[0_12px_32px_rgba(3,46,110,0.12)]",
          panel === "track" ? "w-[min(288px,calc(100%-32px))]" : "w-[236px]",
        )}
      >
        {panel === "track" ? (
          <>
            {/* 학교의 모든 트랙이 나와 길다. 이름으로 찾게 하고, 찾는 동안에는 묶음 제목 없이 맞는 것만 보여준다 */}
            <input
              type="search"
              aria-label="트랙 검색"
              placeholder="트랙 이름"
              value={word}
              onChange={(event) => setWord(event.target.value)}
              className="bg-surface placeholder:text-muted mx-1 mt-1 mb-1.5 h-10 flex-none rounded-[10px] px-3 text-base outline-none"
            />
            <div role="radiogroup" aria-label="트랙" className="flex flex-col">
              {shownTracks.map((option, index) => {
                const head =
                  !key && option.group !== shownTracks[index - 1]?.group ? option.group : null;
                return (
                  <div key={option.id}>
                    {head && (
                      <p
                        className={cn(
                          "text-muted px-3 pt-2.5 pb-1 text-xs font-bold",
                          index > 0 && "border-surface-2 mt-1 border-t",
                        )}
                      >
                        {head}
                      </p>
                    )}
                    <button
                      type="button"
                      role="radio"
                      aria-checked={option.id === track}
                      onClick={() => onTrack(option.id === track ? null : option.id)}
                      className={cn(
                        optionRow,
                        "hover:bg-surface/70 min-h-11 transition-colors duration-200",
                      )}
                    >
                      <Box round on={option.id === track} />
                      <span className="min-w-0 flex-1 text-[14.5px] font-semibold break-keep">
                        {option.name}
                      </span>
                      {option.tag && (
                        <span className="text-muted flex-none text-xs">{option.tag}</span>
                      )}
                    </button>
                  </div>
                );
              })}
              {shownTracks.length === 0 && (
                <p className="text-muted px-3 py-5 text-center text-sm">찾는 트랙이 없어요</p>
              )}
            </div>
          </>
        ) : (
          <>
            {options.map((option) => (
              <button
                key={option.value}
                type="button"
                role="checkbox"
                aria-checked={draft.includes(option.value)}
                onClick={() => flip(option.value)}
                className={optionRow}
              >
                <Box on={draft.includes(option.value)} />
                <span className="text-[14.5px] font-semibold">{option.label}</span>
              </button>
            ))}
            <div className="border-surface-2 mt-1 flex gap-1.5 border-t px-1.5 pt-2 pb-1">
              <button
                type="button"
                onClick={() => setDraft([])}
                className="press bg-surface h-10 flex-1 rounded-[10px] text-sm font-bold"
              >
                초기화
              </button>
              <button
                type="button"
                onClick={() =>
                  panel === "grade"
                    ? onGrades(draft.filter((value) => typeof value === "number"))
                    : onGroups(draft.filter((value) => typeof value === "string"))
                }
                className="press bg-primary h-10 flex-1 rounded-[10px] text-sm font-bold text-white"
              >
                적용
              </button>
            </div>
          </>
        )}
      </motion.div>
    </>
  );
}
