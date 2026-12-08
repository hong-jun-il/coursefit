"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence } from "motion/react";
import Link from "next/link";
import { useState } from "react";
import { Intro, Rise } from "@/components/ui";
import { errorMessage } from "@/lib/api";
import { queryKeys } from "@/lib/queryKeys";
import { toast } from "@/stores/toastStore";
import type { MainRoadmap, RoadmapTerm } from "@/types/roadmap";
import { credits } from "@/utils/format";
import { shortUnitName } from "@/utils/korean";
import { roadmapApi } from "../api";
import { AddSheet } from "./AddSheet";
import { DeleteTermDialog } from "./DeleteTermDialog";
import { TermFold } from "./TermFold";
import { TermSheet } from "./TermSheet";

const keyOf = (term: { year: number; term: number }) => `${term.year}-${term.term}`;

/** 처음에는 이번 학기와 바로 다음에 올 학기만 펼쳐 둔다. */
function initialOpen(terms: RoadmapTerm[]): ReadonlySet<string> {
  const current = terms.find((term) => term.state === "current");
  const next = terms.find((term) => term.state === "planned");
  return new Set([current, next].filter((term) => term !== undefined).map(keyOf));
}

/** 화면 위에 겹쳐 연 시트. 담기 시트는 학기 줄에서 바로 열거나(list), 학기 상세에서 연다(detail). */
type Sheet = { key: string; view: "detail" | "add"; from: "list" | "detail" };

/** 3c-1 내 로드맵: 학기를 접고 펴는 목록. 펼친 학기는 교과, 비교과, 자격증, 교외 활동 상자로 나뉜다. */
export function RoadmapListView({
  data,
  intro,
}: {
  data: MainRoadmap;
  /** 등장 효과를 틀지 */
  intro: boolean;
}) {
  const { summary, student } = data;
  const tracks = [student.program.track1, student.program.track2].filter((t) => t !== null);
  const terms = data.years.flatMap((y) => y.terms);
  const [open, setOpen] = useState(() => initialOpen(terms));
  const [sheet, setSheet] = useState<Sheet | null>(null);
  // 방금 추가한 학기. 다시 받은 목록에 나타나면 펼쳐서 파란 테두리로 보여준다
  const [fresh, setFresh] = useState<string | null>(null);
  const client = useQueryClient();
  const refetch = () => {
    client.invalidateQueries({ queryKey: queryKeys.roadmap });
    client.invalidateQueries({ queryKey: queryKeys.home });
  };
  const addTerm = useMutation({
    mutationFn: roadmapApi.addTerm,
    onSuccess: (added) => {
      const key = keyOf(added);
      setFresh(key);
      setOpen((prev) => new Set(prev).add(key));
      refetch();
    },
    onError: (error) => toast(errorMessage(error)),
  });
  // 지울지 묻고 있는 학기
  const [deleting, setDeleting] = useState<{ year: number; term: number } | null>(null);
  const removeTerm = useMutation({
    mutationFn: roadmapApi.removeTerm,
    onSuccess: () => {
      setFresh(null);
      setDeleting(null);
      refetch();
      // 비교과 담기도 함께 풀릴 수 있다
      client.invalidateQueries({ queryKey: ["programs"] });
    },
    onError: (error) => {
      setDeleting(null);
      toast(errorMessage(error));
    },
  });
  // 서버에서 다시 받은 값으로 열려 있는 학기를 찾는다 (담거나 빼면 내용이 바뀐다)
  const shown = sheet ? terms.find((term) => keyOf(term) === sheet.key) : undefined;

  const allOpen = terms.every((term) => open.has(keyOf(term)));
  const toggleAll = () => setOpen(allOpen ? new Set() : new Set(terms.map(keyOf)));
  const toggle = (key: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  const closeSheet = () => setSheet(null);
  // 학기 상세에서 연 담기 시트를 닫으면 학기 상세로 돌아간다
  const closeAdd = () =>
    setSheet((prev) => (prev?.from === "detail" ? { ...prev, view: "detail" } : null));

  const groups = [
    { title: "지난 학기", terms: terms.filter((term) => term.state === "done") },
    { title: "이번 학기와 남은 학기", terms: terms.filter((term) => term.state !== "done") },
  ].filter((group) => group.terms.length > 0);

  return (
    <div className="flex flex-1 flex-col">
      <Intro play={intro} className="flex flex-1 flex-col">
        <div className="flex items-center gap-2.5 px-5 pt-3">
          <h1 className="flex-none text-2xl font-extrabold tracking-[-0.03em]">로드맵</h1>
          {tracks.length > 0 && (
            <span className="bg-primary-soft text-primary-strong min-w-0 truncate rounded-lg px-[9px] py-[5px] text-[12.5px] font-bold">
              {tracks.map((t) => shortUnitName(t.name)).join(" × ")}
            </span>
          )}
          <Link
            href="/roadmap/seniors"
            className="border-primary-line text-primary-strong ml-auto flex min-h-11 flex-none items-center gap-1 rounded-xl border px-3 text-[13.5px] font-bold transition-opacity duration-150 active:opacity-60"
          >
            선배 로드맵 ›
          </Link>
        </div>
        <p className="text-muted flex items-baseline gap-2.5 px-5 pt-1.5 text-sm">
          <span>
            평점{" "}
            <b className="text-ink text-base">
              {summary.gpa !== null ? summary.gpa.toFixed(2) : "-"}
            </b>{" "}
            / {summary.gpa_max}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            이수 <b className="text-ink text-base">{credits(summary.earned)}</b> /{" "}
            {summary.required}학점
          </span>
        </p>
        <div className="flex flex-col gap-2 px-4 pt-4 pb-2">
          {groups.map((group, i) => (
            <Rise key={group.title}>
              <section className="flex flex-col gap-2">
                {i === 0 ? (
                  <div className="flex items-center justify-between px-1.5">
                    <h2 className="text-muted text-[13.5px] font-bold">{group.title}</h2>
                    <button
                      type="button"
                      onClick={toggleAll}
                      className="text-primary-strong flex min-h-11 items-center text-[13.5px] font-bold transition-opacity duration-150 active:opacity-60"
                    >
                      {allOpen ? "모두 접기" : "모두 펼치기"}
                    </button>
                  </div>
                ) : (
                  <h2 className="text-muted px-1.5 pt-3.5 pb-0.5 text-[13.5px] font-bold">
                    {group.title}
                  </h2>
                )}
                {group.terms.map((term) => {
                  const key = keyOf(term);
                  return (
                    <TermFold
                      key={key}
                      term={term}
                      open={open.has(key)}
                      onToggle={() => toggle(key)}
                      onAdd={() => setSheet({ key, view: "add", from: "list" })}
                      onDetail={() => setSheet({ key, view: "detail", from: "detail" })}
                      fresh={fresh === key}
                      onDelete={() => setDeleting({ year: term.year, term: term.term })}
                    />
                  );
                })}
              </section>
            </Rise>
          ))}
          {/* 4학년 2학기 뒤에 더 다닐 학기는 학생이 직접 추가한다 */}
          <button
            type="button"
            onClick={() => addTerm.mutate()}
            disabled={addTerm.isPending}
            className="border-line-dash text-primary-strong flex min-h-[52px] items-center justify-center gap-1.5 rounded-[14px] border-[1.5px] border-dashed text-[14.5px] font-bold transition-opacity duration-150 active:opacity-60 disabled:opacity-50"
          >
            <span aria-hidden="true" className="text-lg leading-none">
              +
            </span>
            학기 추가
          </button>
        </div>
        <div className="mx-5 mt-auto pt-3.5 pb-2">
          <Link
            href="/roadmap/track-change"
            className="border-line text-primary-strong flex min-h-[52px] items-center gap-2.5 border-t transition-opacity duration-150 active:opacity-60"
          >
            <span className="flex flex-1 flex-wrap items-baseline gap-x-2">
              <span className="text-[14.5px] font-bold">트랙 바꿔보기</span>
              <span className="text-muted text-[12.5px]">
                바꾸면 졸업이 어떻게 달라지는지 미리 봐요
              </span>
            </span>
            <span className="text-lg">›</span>
          </Link>
        </div>
      </Intro>
      {/* 시트는 화면 전체를 덮으므로 등장 효과의 틀 밖에 둔다 */}
      <AnimatePresence>
        {shown && sheet?.view === "detail" && (
          <TermSheet
            key={`detail-${sheet.key}`}
            term={shown}
            onClose={closeSheet}
            onAdd={() => setSheet({ key: sheet.key, view: "add", from: "detail" })}
          />
        )}
        {deleting && (
          <DeleteTermDialog
            key="delete-term"
            year={deleting.year}
            term={deleting.term}
            pending={removeTerm.isPending}
            onConfirm={() => removeTerm.mutate(deleting)}
            onClose={() => setDeleting(null)}
          />
        )}
        {shown && sheet?.view === "add" && (
          <AddSheet
            key={`add-${sheet.key}`}
            term={shown}
            onClose={closeAdd}
            upcoming={shown === terms.find((term) => term.state === "planned")}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
