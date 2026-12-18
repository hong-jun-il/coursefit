"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { AddButton } from "@/components/ui";
import { BackIcon } from "@/components/ui/icons";
import { errorMessage } from "@/lib/api";
import { queryKeys } from "@/lib/queryKeys";
import { toast } from "@/stores/toastStore";
import type {
  OnlineGroup,
  RecognitionGroup,
  RecognitionProgram,
  RoadmapTerm,
} from "@/types/roadmap";
import { roadmapApi } from "../../api";
import { termName } from "../parts";

/** 학점 인정 탭에서 고른 것. 같은 시트에서 학점 고르기(3f-2)나 강좌 담기(3i-2)로 넘어간다 */
export type CreditTarget =
  | { kind: "program"; group: RecognitionGroup; program: RecognitionProgram }
  | { kind: "online"; group: OnlineGroup };

const range = (group: RecognitionGroup) =>
  `학기당 ${group.term_min}~${group.term_max}학점 · 재학 중 ${group.total_max}학점까지`;

/** 3f-1 · 3i-1 학점 인정 탭: 과정별 프로그램과, 아래쪽의 K-MOOC. */
export function RecognitionTab({
  roadmapId,
  term,
  onPick,
}: {
  roadmapId: number;
  term: RoadmapTerm;
  onPick: (target: CreditTarget) => void;
}) {
  const { data } = useQuery({
    queryKey: queryKeys.addOptions(roadmapId, term.year, term.term, "recognition", ""),
    queryFn: () => roadmapApi.recognitionOptions(roadmapId, term),
  });
  if (!data) return null;

  return (
    <div className="flex flex-col px-5">
      {data.groups.map((group) => (
        <section key={group.id} aria-label={group.name}>
          <h3 className="flex items-baseline gap-2 pt-6 pb-1.5">
            <span className="text-[17px] font-extrabold tracking-[-0.02em]">{group.name}</span>
            <span className="text-muted text-[12.5px] font-normal">{range(group)}</span>
          </h3>
          <ul className="flex flex-col">
            {group.programs.map((program) => (
              <li
                key={program.id}
                className="border-surface-2 flex min-h-[60px] items-center gap-3 border-t py-2 first:border-t-0"
              >
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="text-[15px] font-semibold">{program.name}</span>
                  <span className="text-muted text-[12.5px]">{program.dept}</span>
                </span>
                <AddButton
                  name={program.name}
                  added={program.state === "added"}
                  onClick={() => onPick({ kind: "program", group, program })}
                />
              </li>
            ))}
          </ul>
        </section>
      ))}
      {data.online.map((group) => (
        <section key={group.id} aria-label={group.name} className="flex flex-col">
          <h3 className="pt-6 pb-2 text-[17px] font-extrabold tracking-[-0.02em]">{group.name}</h3>
          <div className="flex flex-col gap-2.5">
            {group.limits.map((limit, index) => {
              // 첫 줄은 위의 제목이 이름이다
              const label = index === 0 ? "" : `${limit.name} `;
              return (
                <div key={limit.name} className="flex flex-col gap-1.5">
                  <div
                    role="img"
                    aria-label={`${label}${limit.max}학점 중 ${limit.used}학점`}
                    className="bg-track-soft h-1.5 overflow-hidden rounded-full"
                  >
                    <div
                      className="bg-primary h-full transition-[width] duration-500"
                      style={{ width: `${Math.min(100, (limit.used / limit.max) * 100)}%` }}
                    />
                  </div>
                  <span className="text-muted text-[12.5px]">
                    {label}
                    {limit.used} / {limit.max}학점
                  </span>
                </div>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => onPick({ kind: "online", group })}
            className="border-line-dash press mt-2 flex min-h-[52px] items-center gap-2.5 rounded-[14px] border-[1.5px] border-dashed bg-white px-3.5"
          >
            <span aria-hidden="true" className="text-primary text-lg font-bold">
              +
            </span>
            <span className="text-primary-strong flex-1 text-left text-[14.5px] font-bold">
              강좌 담기
            </span>
          </button>
        </section>
      ))}
    </div>
  );
}

/** 학점 고르기 시트의 여백. */
export const creditSheet = "flex flex-col px-5 pb-[30px]";

/** 담거나 고친 뒤 로드맵과 담기 목록, 홈을 다시 받는다. 담지 못하면 토스트로 알린다. */
function useSaveCredit(onDone: () => void) {
  const client = useQueryClient();
  const settle = {
    onSuccess: () => {
      client.invalidateQueries({ queryKey: queryKeys.roadmap });
      client.invalidateQueries({ queryKey: queryKeys.home });
      onDone();
    },
    onError: (e: unknown) => toast(errorMessage(e)),
  };
  return {
    put: useMutation({ mutationFn: roadmapApi.putRecognition, ...settle }),
    remove: useMutation({ mutationFn: roadmapApi.removeItem, ...settle }),
  };
}

/** 시트 맨 위: 뒤로 가기와 제목. */
function Head({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <div className="-ml-3.5 flex items-center pt-3">
      <button
        type="button"
        onClick={onBack}
        aria-label="뒤로"
        className="flex size-11 flex-none items-center justify-center"
      >
        <BackIcon size={22} />
      </button>
      <h2 className="min-w-0 text-[19px] font-extrabold tracking-[-0.02em]">{title}</h2>
    </div>
  );
}

const stepButton =
  "size-11 flex-none rounded-xl bg-white text-[22px] font-semibold text-muted transition-colors duration-200 disabled:text-line-strong";

/** 3f-2 인정 학점 고르기: 이 학기에 인정받을 학점을 고른다. 담아 둔 것이면 학점을 고치거나 뺀다. */
export function RecognitionEdit({
  roadmapId,
  term,
  group,
  program,
  onDone,
}: {
  roadmapId: number;
  term: RoadmapTerm;
  group: RecognitionGroup;
  program: RecognitionProgram;
  /** 담거나 빼면 학점 인정 탭으로 돌아간다 */
  onDone: () => void;
}) {
  const added = program.state === "added" && program.plan_index !== null;
  const top = program.max;
  // 처음 담을 때는 가장 작은 학점부터 올린다
  const [value, setValue] = useState(program.credits ?? group.term_min);
  const { put, remove } = useSaveCredit(onDone);
  const pending = put.isPending || remove.isPending;
  const possible = top >= group.term_min;
  const total = program.others + value;
  const left = Math.max(0, group.total_max - total);

  return (
    <>
      <Head title={program.name} onBack={onDone} />
      <p className="text-muted pt-1 text-[13.5px]">
        {termName(term)} · {group.name}
      </p>
      <div className="bg-surface mt-5 flex flex-col gap-2.5 rounded-2xl px-4 py-3.5">
        <span className="text-muted text-[13.5px] font-bold">인정 학점</span>
        <div className="flex items-center gap-3">
          <button
            type="button"
            aria-label="1학점 줄이기"
            disabled={!possible || value <= group.term_min}
            onClick={() => setValue((v) => v - 1)}
            className={stepButton}
          >
            −
          </button>
          <span className="flex-1 text-center text-2xl font-extrabold tracking-[-0.02em] tabular-nums">
            {value}
            <span className="text-sm font-bold">학점</span>
          </span>
          <button
            type="button"
            aria-label="1학점 늘리기"
            disabled={!possible || value >= top}
            onClick={() => setValue((v) => v + 1)}
            className={stepButton}
          >
            +
          </button>
        </div>
        <span className="text-muted text-[12.5px] leading-[1.5]">
          한 학기 {group.term_min}~{group.term_max}학점
        </span>
      </div>
      <div className="mt-3 flex flex-col gap-1.5">
        <div className="flex justify-between text-[13.5px]">
          <span className="font-bold">{group.name} 재학 중 인정</span>
          <span className="text-muted">
            <b className="text-ink">{total}</b> / {group.total_max}학점
          </span>
        </div>
        <div
          role="img"
          aria-label={`${group.total_max}학점 중 ${total}학점`}
          className="bg-track-soft h-2 overflow-hidden rounded-full"
        >
          <div
            className="bg-primary h-full rounded-full transition-[width] duration-200"
            style={{ width: `${Math.min(100, (total / group.total_max) * 100)}%` }}
          />
        </div>
        <span className="text-muted text-[12.5px]">남은 인정 학점 {left}학점</span>
      </div>
      <div className="mt-[22px] flex gap-2">
        {added && (
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              remove.mutate({
                roadmap_id: roadmapId,
                year: term.year,
                term: term.term,
                index: program.plan_index ?? 0,
                name: program.name,
              })
            }
            className="bg-surface press h-14 w-28 flex-none rounded-2xl text-base font-bold disabled:opacity-50"
          >
            빼기
          </button>
        )}
        <button
          type="button"
          disabled={pending || !possible}
          onClick={() =>
            put.mutate({
              roadmap_id: roadmapId,
              year: term.year,
              term: term.term,
              group: group.id,
              program: program.id,
              credits: value,
              ...(added && { index: program.plan_index ?? 0 }),
            })
          }
          className="bg-primary press h-14 flex-1 rounded-2xl text-base font-bold text-white disabled:opacity-50"
        >
          담기
        </button>
      </div>
    </>
  );
}
