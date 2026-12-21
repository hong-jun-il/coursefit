"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Spinner } from "@/components/ui";
import { LoadError } from "@/components/ui/LoadError";
import { ApiError } from "@/lib/api";
import { queryKeys } from "@/lib/queryKeys";
import type { DemandView, OpenedCourse, UnopenedCourse } from "@/types/admin";
import { cn } from "@/utils/cn";
import { adminApi, fileUrl, type DemandFilter } from "../api";
import { useAdmin } from "../components/AdminFrame";
import {
  Bar,
  Empty,
  headButton,
  LineTabs,
  ListAndDetail,
  Page,
  PageHead,
  Panel,
  pickedRow,
  SearchBox,
  Waiting,
} from "../components/parts";
import { LockedChoice, Picker } from "../components/Picker";
import { useAddress } from "../components/useAddress";
import { CourseDetail } from "./CourseDetail";

type Tab = "opened" | "not_opened";
const plain = (text: string) => text.toLowerCase().replace(/[\sㆍ·・]/g, "");
const keyOf = (course: { code: string | null; name: string }) => course.code ?? course.name;

/** 수강 수요 (시안 A3). 과목마다 시간표에 담은 학생과 로드맵에 넣은 학생을 세어, 분반이 모자란 과목을 찾는다. */
export function DemandScreen() {
  const me = useAdmin();
  const [params, address] = useAddress();
  const filter: DemandFilter = {
    term: params.get("term"),
    division: params.get("division"),
    unit: params.get("unit"),
  };
  const query = useQuery({
    queryKey: queryKeys.adminDemand(filter),
    queryFn: () => adminApi.demand(filter),
    // 다른 학기나 학부를 고르는 동안 앞의 표를 그대로 둔다
    placeholderData: (before) => before,
  });
  // 다른 관리자가 준 주소처럼 내가 볼 수 없는 학부나 없는 학기면, 처음 보일 것을 보여준다
  const lost =
    query.error instanceof ApiError &&
    query.error.status === 404 &&
    Object.values(filter).some((value) => value !== null);
  useEffect(() => {
    if (lost) address({ term: null, division: null, unit: null });
  }, [lost, address]);
  const [word, setWord] = useState("");
  const view = query.data;
  const divisions = view?.colleges.flatMap((c) => c.divisions) ?? [];
  const units = divisions.find((d) => d.name === view?.division)?.units ?? [];

  return (
    <Page>
      <PageHead title="수강 수요">
        {view && (
          <a href={fileUrl("/demand.xlsx", filter)} download className={headButton()}>
            엑셀로 받기
          </a>
        )}
      </PageHead>
      {query.isError && !lost && <LoadError error={query.error} />}
      {query.isPending && <Spinner />}
      {view && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            {me.college && <LockedChoice>{me.college}</LockedChoice>}
            <Picker
              label="학기"
              value={view.term}
              groups={[{ items: view.terms.map((t) => ({ value: t.term, label: t.label })) }]}
              onChange={(term) => address({ term })}
            />
            <Picker
              label="학부"
              searchable={!me.college}
              value={view.division}
              groups={view.colleges.map((c) => ({
                label: me.college ? undefined : c.name,
                items: c.divisions.map((d) => ({ value: d.name, label: d.name })),
              }))}
              onChange={(division) => address({ division, unit: null })}
            />
            {units.length > 1 && (
              <Picker
                label="트랙"
                value={view.unit}
                groups={[
                  {
                    items: [
                      { value: null as string | null, label: "전체 트랙" },
                      ...units.map((u) => ({ value: u.id as string | null, label: u.name })),
                    ],
                  },
                ]}
                onChange={(unit) => address({ unit })}
              />
            )}
            <SearchBox
              label="과목명, 과목코드 검색"
              value={word}
              onChange={setWord}
              className="min-w-[200px] flex-1"
            />
          </div>
          <Waiting on={query.isPlaceholderData}>
            <Courses
              // 다른 학기나 학부를 고르면 고른 과목과 탭을 처음으로 되돌린다
              key={`${view.term} ${view.division} ${view.unit}`}
              view={view}
              word={word}
            />
          </Waiting>
        </>
      )}
    </Page>
  );
}

function Courses({ view, word }: { view: DemandView; word: string }) {
  // 강의시간표가 아직 나오지 않은 학기에는 열린 과목이 없다. 편성된 과목에 몇 명이 계획했는지만 본다
  const [tab, setTab] = useState<Tab>(view.released ? "opened" : "not_opened");
  const [picked, setPicked] = useState<string | null>(null);
  const found = <T extends { code: string | null; name: string }>(courses: T[]) =>
    courses.filter(
      (c) =>
        plain(c.name).includes(plain(word)) || (c.code ?? "").toLowerCase().includes(plain(word)),
    );
  const opened = found(view.opened);
  const unopened = found(view.not_opened);
  const shown: (OpenedCourse | UnopenedCourse)[] = tab === "opened" ? opened : unopened;
  const current = shown.find((c) => keyOf(c) === picked) ?? shown[0];
  return (
    <ListAndDetail
      picked={picked}
      detail={current && <CourseDetail course={current} />}
      list={
        <Panel className="min-w-0 px-[22px] pb-2.5">
          <LineTabs
            size="md"
            label="과목 구분"
            value={tab}
            onChange={(id) => {
              setTab(id);
              setPicked(null);
            }}
            tabs={[
              ...(view.released
                ? [{ id: "opened" as const, label: "개설 과목", count: opened.length }]
                : []),
              {
                id: "not_opened",
                label: view.released ? "미개설 과목" : "편성 과목",
                count: unopened.length,
              },
            ]}
          />
          {!current ? (
            <Empty>{word ? "찾는 과목이 없어요" : "과목이 없어요"}</Empty>
          ) : tab === "opened" ? (
            <OpenedTable courses={opened} current={keyOf(current)} onPick={setPicked} />
          ) : (
            <UnopenedTable courses={unopened} current={keyOf(current)} onPick={setPicked} />
          )}
        </Panel>
      }
    />
  );
}

const HEAD = "text-muted min-h-11 text-[12.5px] font-bold";
const ROW =
  "border-surface-2 min-h-[58px] w-full rounded-[10px] text-left transition-colors duration-150";
const NUMBER = "text-right text-[14.5px] font-semibold tabular-nums";

function CourseName({ course }: { course: OpenedCourse | UnopenedCourse }) {
  return (
    <span className="flex min-w-0 flex-col gap-0.5">
      {/* 띄어쓰기가 없는 긴 이름은 글자 사이에서 줄을 바꾼다. 옆의 막대를 덮지 않는다 */}
      <span className="text-[14.5px] font-bold [overflow-wrap:anywhere] break-keep">
        {course.name}
      </span>
      <span className="text-muted text-[12.5px] tabular-nums">
        {[course.code, course.category].filter(Boolean).join(" · ")}
      </span>
    </span>
  );
}

type TableProps<T> = { courses: T[]; current: string; onPick: (key: string) => void };

const OPENED =
  "grid grid-cols-[minmax(110px,1.2fr)_minmax(88px,1fr)_74px_28px_74px] items-center gap-2.5 px-3 xl:gap-3.5";

/** 분반 하나에 담은 학생이 많은 과목부터. */
function OpenedTable({ courses, current, onPick }: TableProps<OpenedCourse>) {
  const most = Math.max(...courses.map((c) => c.per_section), 1);
  return (
    <div className="relative -mx-3 overflow-x-auto">
      <div className="min-w-[440px]">
        <div className={cn(OPENED, HEAD)}>
          <span>과목</span>
          <span>분반당 인원</span>
          <span className="text-right">장바구니 인원</span>
          <span className="text-right">분반</span>
          <span className="text-right">로드맵 인원</span>
        </div>
        <ul>
          {courses.map((course) => {
            const key = keyOf(course);
            const on = key === current;
            return (
              <li key={key} className="border-surface-2 border-t first:border-t-0">
                <button
                  type="button"
                  aria-current={on ? "true" : undefined}
                  onClick={() => onPick(key)}
                  className={cn(OPENED, ROW, on ? pickedRow : "hover:bg-surface/70")}
                >
                  <CourseName course={course} />
                  <span className="flex items-center gap-2.5">
                    <Bar track value={course.per_section} max={most} />
                    <span className="w-11 text-right text-[15px] font-extrabold tabular-nums">
                      <span className="sr-only">분반당 </span>
                      {course.per_section}명
                    </span>
                  </span>
                  <span className={NUMBER}>
                    <span className="sr-only">장바구니 </span>
                    {course.picked.toLocaleString()}명
                  </span>
                  <span className={NUMBER}>
                    {course.sections.length}
                    <span className="sr-only">개 분반</span>
                  </span>
                  <span className={NUMBER}>
                    <span className="sr-only">로드맵 </span>
                    {course.planned.toLocaleString()}명
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

const UNOPENED =
  "grid grid-cols-[minmax(120px,1.1fr)_minmax(110px,1.4fr)_64px] items-center gap-3.5 px-3";

/** 로드맵에 넣은 학생이 많은 과목부터 (시안 A3-1). */
function UnopenedTable({ courses, current, onPick }: TableProps<UnopenedCourse>) {
  const most = Math.max(...courses.map((c) => c.planned), 1);
  return (
    <div className="relative -mx-3 overflow-x-auto">
      <div className="min-w-[380px]">
        <div className={cn(UNOPENED, HEAD)}>
          <span>과목</span>
          <span>로드맵 인원</span>
          <span className="text-right">편성 학기</span>
        </div>
        <ul>
          {courses.map((course) => {
            const key = keyOf(course);
            const on = key === current;
            return (
              <li key={key} className="border-surface-2 border-t first:border-t-0">
                <button
                  type="button"
                  aria-current={on ? "true" : undefined}
                  onClick={() => onPick(key)}
                  className={cn(UNOPENED, ROW, on ? pickedRow : "hover:bg-surface/70")}
                >
                  <CourseName course={course} />
                  <span className="flex items-center gap-2.5">
                    <Bar track value={course.planned} max={most} />
                    <span className="w-12 text-right text-[15px] font-extrabold tabular-nums">
                      {course.planned.toLocaleString()}명
                    </span>
                  </span>
                  <span className={NUMBER}>
                    {course.year}-{course.term}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
