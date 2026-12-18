"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { AddButton } from "@/components/ui";
import { CloseIcon } from "@/components/ui/icons";
import { errorMessage } from "@/lib/api";
import { queryKeys } from "@/lib/queryKeys";
import { toast } from "@/stores/toastStore";
import type { MdCourse, MdOption, MdProgress } from "@/types/roadmap";
import { cn } from "@/utils/cn";
import { credits } from "@/utils/format";
import { roadmapApi } from "../api";
import { termName } from "./parts";

/** "유형1 · 융합형" */
const typeLabel = (md: MdOption) => `유형${md.type} · ${md.kind}`;

/** 칩에 쓰는 짧은 이름: 끝의 "전문가 과정", "과정", "MD"를 뗀다 ("안전·신뢰 AI 전문가 과정" → "안전·신뢰 AI") */
const shortName = (name: string) =>
  name.replace(/\s*(전문가\s*과정|전문과정|과정|MD)$/u, "").trim() || name;

/** MD 시트의 여백과 높이. 고르기는 목록이 길어 화면의 92%를 채운다. */
export const mdSheet = (view: string) =>
  view === "md-pick"
    ? "flex h-[calc(92dvh-14px)] flex-col pt-1.5"
    : "flex max-h-[86dvh] flex-col overflow-y-auto overscroll-contain px-5 pb-[30px]";

/** 3g-0 · 3g-1 로드맵 윗줄의 MD 칩. 고르기 전에는 "+ MD", 고른 뒤에는 진행 학점과 함께 보인다. */
export function MdChip({ md, onOpen }: { md: MdProgress | null; onOpen: () => void }) {
  if (!md) {
    return (
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={onOpen}
        className="border-line-dash text-muted press rounded-lg border-[1.5px] border-dashed bg-white px-[9px] py-1 text-[12.5px] font-bold"
      >
        + MD
      </button>
    );
  }
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      onClick={onOpen}
      className="bg-success-soft text-success-deep press rounded-lg px-[9px] py-[5px] text-[12.5px] font-bold"
    >
      MD {shortName(md.name)} {credits(md.taken + md.planned)}/{md.required}
    </button>
  );
}

/** 3g-2 MD 고르기: 2026학년도 운영 과정 가운데 하나를 고른다. 고르면 시트를 닫는다. */
export function MdPick({
  roadmapId,
  current,
  onClose,
}: {
  roadmapId: number;
  current: string | null;
  onClose: () => void;
}) {
  const client = useQueryClient();
  const { data } = useQuery({ queryKey: queryKeys.mdOptions, queryFn: roadmapApi.mdOptions });
  // 누르자마자 고른 것으로 보이고, 저장하지 못하면 되돌린다
  const [chosen, setChosen] = useState(current);
  const choose = useMutation({
    mutationFn: (id: string) => roadmapApi.setMd(roadmapId, id),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: queryKeys.roadmap });
      onClose();
    },
    onError: (error) => {
      setChosen(current);
      toast(errorMessage(error));
    },
  });

  return (
    <>
      <div className="flex h-11 flex-none items-center pr-2 pl-5">
        <h2 className="flex-1 text-[17px] font-extrabold tracking-[-0.02em]">MD 고르기</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="닫기"
          className="text-muted flex size-11 items-center justify-center"
        >
          <CloseIcon size={20} />
        </button>
      </div>
      <div
        role="radiogroup"
        aria-label="MD 과정"
        className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-5 pb-4"
      >
        {data?.options.map((md) => {
          const on = md.id === chosen;
          return (
            <button
              key={md.id}
              type="button"
              role="radio"
              aria-checked={on}
              disabled={choose.isPending}
              onClick={() => {
                setChosen(md.id);
                choose.mutate(md.id);
              }}
              className={cn(
                "-mx-3 flex min-h-[60px] items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors duration-200",
                on ? "bg-primary-soft" : "border-surface-2 border-t first:border-t-0",
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  "size-[22px] flex-none rounded-full bg-white transition-[border] duration-200",
                  on ? "border-primary border-[7px]" : "border-line-strong border-2",
                )}
              />
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className={cn("text-[15px] font-bold", on && "text-primary-deep")}>
                  {md.name}
                </span>
                <span className="text-muted text-[12.5px]">{typeLabel(md)}</span>
              </span>
            </button>
          );
        })}
      </div>
    </>
  );
}

/** 과목 줄의 오른쪽: 들은 과목은 성적(수강 중이면 학기), 담은 과목은 학기, 아직이면 담기. */
function CourseState({
  course,
  pending,
  onAdd,
}: {
  course: MdCourse;
  pending: boolean;
  onAdd: () => void;
}) {
  if (course.state === "taken" && course.grade) {
    return (
      <span className="text-success-deep flex-none text-[13px] font-bold">{course.grade}</span>
    );
  }
  if (course.term) {
    return (
      <span className="text-muted flex-none text-[12.5px] font-semibold">
        {termName(course.term)}
      </span>
    );
  }
  // 편성표에서 찾지 못한 과목은 학점을 몰라 담지 못한다
  if (course.credits === null) return null;
  return <AddButton name={course.name} added={false} disabled={pending} onClick={onAdd} />;
}

/** 3g-3 MD 상세: 과정 과목과 들은·담은 상태. 9학점을 채우면 이수다. */
export function MdDetail({
  roadmapId,
  md,
  onClose,
}: {
  roadmapId: number;
  md: MdProgress;
  onClose: () => void;
}) {
  const client = useQueryClient();
  const refetch = () => {
    client.invalidateQueries({ queryKey: queryKeys.roadmap });
    client.invalidateQueries({ queryKey: queryKeys.home });
  };
  const add = useMutation({
    mutationFn: (name: string) => roadmapApi.addMdCourse(roadmapId, name),
    onSuccess: refetch,
    onError: (error) => toast(errorMessage(error)),
  });
  const drop = useMutation({
    mutationFn: () => roadmapApi.setMd(roadmapId, null),
    onSuccess: () => {
      refetch();
      onClose();
    },
    onError: (error) => toast(errorMessage(error)),
  });
  const width = (value: number) => `${Math.min(100, (value / md.required) * 100)}%`;

  return (
    <>
      <h2 className="pt-3 text-[19px] font-extrabold tracking-[-0.02em]">{md.name}</h2>
      <p className="text-muted pt-1 text-[13.5px]">{typeLabel(md)}</p>
      <div className="mt-4 flex flex-col gap-1.5">
        <div className="flex justify-between text-[13.5px]">
          <span className="font-bold">이수</span>
          <span className="text-muted">
            <b className="text-ink">{credits(md.taken + md.planned)}</b> / {md.required}학점
          </span>
        </div>
        <div
          role="img"
          aria-label={`${md.required}학점 중 들은 ${credits(md.taken)}학점, 담은 ${credits(md.planned)}학점`}
          className="bg-track-soft flex h-2 overflow-hidden rounded-full"
        >
          <div
            className="bg-success-deep h-full transition-[width] duration-500"
            style={{ width: width(md.taken) }}
          />
          <div
            className="bg-success-light h-full transition-[width] duration-500"
            style={{ width: width(md.planned) }}
          />
        </div>
      </div>
      <ul className="mt-3.5 flex flex-col">
        {md.courses.map((course) => (
          <li
            key={course.name}
            className="border-surface-2 flex min-h-14 items-center gap-3 border-t py-1.5 first:border-t-0"
          >
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-[15px] font-bold">{course.name}</span>
              {course.credits !== null && (
                <span className="text-muted text-[12.5px]">{credits(course.credits)}학점</span>
              )}
            </span>
            <CourseState
              course={course}
              pending={add.isPending}
              onAdd={() => add.mutate(course.name)}
            />
          </li>
        ))}
      </ul>
      <div className="mt-[18px] flex flex-none gap-2">
        <button
          type="button"
          disabled={drop.isPending}
          onClick={() => drop.mutate()}
          className="bg-surface press h-14 w-28 flex-none rounded-2xl text-base font-bold disabled:opacity-50"
        >
          빼기
        </button>
        <button
          type="button"
          onClick={onClose}
          className="bg-primary press h-14 flex-1 rounded-2xl text-base font-bold text-white"
        >
          완료
        </button>
      </div>
    </>
  );
}
