"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams } from "next/navigation";
import { useState } from "react";
import { SubHeader } from "@/components/layout/SubHeader";
import { AddButton, Fold, LaneBox, laneRow, Notice, Spinner, type Lane } from "@/components/ui";
import { homeApi } from "@/features/home/api";
import { roadmapApi } from "@/features/roadmap/api";
import { useRequireStudent } from "@/hooks/useRequireStudent";
import { errorMessage } from "@/lib/api";
import { queryKeys } from "@/lib/queryKeys";
import { toast } from "@/stores/toastStore";
import type { Marks, SeniorDetail, SeniorItem, SeniorTerm, TakeResult } from "@/types/seniors";
import { cn } from "@/utils/cn";
import { seniorsApi } from "./api";
import { Badge, BookmarkIcon, CareerBadges, comboOf, HeartIcon } from "./components/parts";

const ORDER: Lane[] = ["교과", "비교과", "자격증", "교외"];
const keyOf = (term: { year: number; term: number }) => `${term.year}-${term.term}`;

/** 처음에는 없는 항목이 있는 학기와 지금 내 학기만 펼쳐 둔다 (시안 4c). */
function initialOpen(terms: SeniorTerm[]): ReadonlySet<string> {
  return new Set(terms.filter((t) => t.missing > 0 || t.current).map(keyOf));
}

/** 접힌 학기의 한 줄: "교과 5 · 활동 1 · 모두 있어요" */
function counts(term: SeniorTerm): string {
  const parts = [
    term.courses > 0 && `교과 ${term.courses}`,
    term.activities > 0 && `활동 ${term.activities}`,
  ];
  const text = parts.filter(Boolean).join(" · ");
  return term.missing === 0 ? `${text} · 모두 있어요` : text;
}

/** 4c 선배 로드맵 상세: 학기마다 선배가 한 것과 내게 있는지. 없는 것은 내 로드맵에 담는다. */
export function SeniorDetailScreen() {
  const studentId = useRequireStudent();
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const { data, error } = useQuery({
    queryKey: queryKeys.senior(id),
    queryFn: () => seniorsApi.detail(id),
    enabled: Boolean(studentId) && Number.isInteger(id),
    retry: false,
  });

  if (error && !data) {
    return (
      <div className="flex flex-1 flex-col">
        <SubHeader title="선배 로드맵" backHref="/roadmap/seniors" />
        <div className="px-5 pt-6">
          <Notice tone="danger">{errorMessage(error)}</Notice>
        </div>
      </div>
    );
  }
  if (!data) return <Spinner />;
  // 다른 선배의 로드맵으로 옮겨 가면 펼친 학기와 담은 표시를 새로 시작한다
  return <DetailBody key={id} data={data} />;
}

function DetailBody({ data }: { data: SeniorDetail }) {
  const client = useQueryClient();
  const [open, setOpen] = useState(() => initialOpen(data.terms));
  // 이 화면에서 담은 항목과 되돌릴 값. 다시 누르면 되돌린다
  const [taken, setTaken] = useState<Record<string, TakeResult>>({});
  const allOpen = data.terms.every((t) => open.has(keyOf(t)));
  const toggle = (key: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (!next.delete(key)) next.add(key);
      return next;
    });

  const refresh = () => {
    client.invalidateQueries({ queryKey: queryKeys.seniors });
    client.invalidateQueries({ queryKey: queryKeys.roadmap });
    client.invalidateQueries({ queryKey: queryKeys.home });
  };

  const undo = useMutation({
    mutationFn: async ({ result }: { key: string; result: TakeResult }) => {
      if ("program_id" in result.undo) await homeApi.setProgramSaved(result.undo.program_id, false);
      else await roadmapApi.removeItem(result.undo);
    },
    onSuccess: (_done, { key }) => {
      setTaken((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
      refresh();
    },
    onError: (e) => toast(errorMessage(e)),
  });

  const take = useMutation({
    mutationFn: ({ term, item }: { key: string; term: SeniorTerm; item: SeniorItem }) =>
      seniorsApi.take(data.id, { year: term.year, term: term.term, index: item.index }),
    onSuccess: (result, { key }) => {
      setTaken((prev) => ({ ...prev, [key]: result }));
      refresh();
      toast(`내 로드맵 ${result.year}학년 ${result.term}학기에 담았어요`, {
        label: "되돌리기",
        onClick: () => undo.mutate({ key, result }),
      });
    },
    onError: (e) => toast(errorMessage(e)),
  });

  const mark = useMutation({
    mutationFn: ({ kind, on }: { kind: "saved" | "liked"; on: boolean }) =>
      seniorsApi.mark(data.id, kind, on),
    // 누르자마자 바꾸고, 실패하면 되돌린다
    onMutate: async ({ kind, on }) => {
      await client.cancelQueries({ queryKey: queryKeys.senior(data.id) });
      const before = client.getQueryData<SeniorDetail>(queryKeys.senior(data.id));
      client.setQueryData<SeniorDetail>(queryKeys.senior(data.id), (view) => {
        if (!view) return view;
        const count = view[`${kind}_count`] + (on ? 1 : -1);
        return { ...view, [kind]: on, [`${kind}_count`]: Math.max(0, count) } as SeniorDetail;
      });
      return { before };
    },
    onError: (e, _vars, context) => {
      if (context?.before) client.setQueryData(queryKeys.senior(data.id), context.before);
      toast(errorMessage(e));
    },
    onSuccess: (marks: Marks) => {
      client.setQueryData<SeniorDetail>(queryKeys.senior(data.id), (view) =>
        view ? { ...view, ...marks } : view,
      );
    },
    onSettled: () => client.invalidateQueries({ queryKey: ["seniors", "ranking"] }),
  });
  const busy = take.isPending || undo.isPending;
  const combo = comboOf(data.tracks);

  return (
    <div className="flex flex-1 flex-col">
      <SubHeader title="선배 로드맵" backHref="/roadmap/seniors" />
      <div className="flex flex-col gap-2 px-6 pt-2.5">
        {(data.badge || data.company_shown) && (
          <div className="flex items-center gap-1.5">
            <CareerBadges card={data} />
          </div>
        )}
        <h1 className="text-[26px] leading-[1.3] font-extrabold tracking-[-0.03em]">
          {data.lines.length > 0
            ? data.lines.map((line, i) => (
                <span key={line} className="block">
                  {line}
                  {i < data.lines.length - 1 && <span className="sr-only"> · </span>}
                </span>
              ))
            : combo}
        </h1>
        <p className="text-muted text-sm">
          {data.who}
          {data.lines.length > 0 && ` · ${combo}`}
        </p>
      </div>
      <div className="flex flex-col gap-2 px-4 pt-5 pb-2">
        <div className="flex items-center justify-between gap-2.5 px-2 pb-1">
          <span className="text-muted text-sm">
            {data.mine ? (
              "내가 공개한 로드맵이에요"
            ) : (
              <>
                나에게 없는 항목 <b className="text-ink">{data.missing}개</b>
              </>
            )}
          </span>
          <button
            type="button"
            onClick={() => setOpen(allOpen ? new Set() : new Set(data.terms.map(keyOf)))}
            className="text-primary-strong flex min-h-11 items-center text-[13.5px] font-bold transition-opacity duration-150 active:opacity-60"
          >
            {allOpen ? "모두 접기" : "모두 펼치기"}
          </button>
        </div>
        {data.terms.map((term) => {
          const key = keyOf(term);
          const isOpen = open.has(key);
          return (
            <Fold
              key={key}
              label={`${term.year}학년 ${term.term}학기`}
              open={isOpen}
              onToggle={() => toggle(key)}
              closedClassName={term.current ? "border-primary-soft bg-primary-soft" : undefined}
              title={
                <>
                  <span className="flex min-w-0 flex-1 items-center gap-2">
                    <span className="text-[14.5px] font-bold">
                      {term.year}학년 {term.term}학기
                    </span>
                    {term.current &&
                      (isOpen ? (
                        <Badge tone="primary">지금 내 학기</Badge>
                      ) : (
                        <span className="text-primary-strong text-[11.5px] font-bold">
                          지금 내 학기
                        </span>
                      ))}
                    {!term.current && term.missing > 0 && !data.mine && (
                      <Badge tone="primary">없는 항목 {term.missing}</Badge>
                    )}
                  </span>
                  {!isOpen && (
                    <span className="text-muted flex-none text-[12.5px]">{counts(term)}</span>
                  )}
                </>
              }
            >
              {ORDER.map((lane) => {
                const items = term.items.filter((item) => item.lane === lane);
                if (items.length === 0) return null;
                return (
                  <LaneBox
                    key={lane}
                    lane={lane}
                    count={lane === "교과" ? `${items.length}과목` : `${items.length}개`}
                  >
                    {items.map((item) => {
                      const itemKey = `${key}-${item.index}`;
                      const done = taken[itemKey];
                      return (
                        <li key={itemKey} className={cn(laneRow, "py-1 pr-2")}>
                          <span className="min-h-9 min-w-0 flex-1 content-center text-[14.5px] font-semibold">
                            {item.name}
                          </span>
                          {item.grade && (
                            <span
                              className={cn(
                                "flex-none text-[13px] font-extrabold",
                                item.grade.startsWith("A") && "text-primary-strong",
                              )}
                            >
                              {item.grade}
                            </span>
                          )}
                          {done ? (
                            <AddButton
                              added
                              name={item.name}
                              disabled={busy}
                              onClick={() => undo.mutate({ key: itemKey, result: done })}
                            />
                          ) : item.have ? (
                            !data.mine && (
                              <span className="text-muted flex-none text-[12.5px]">
                                내 로드맵에 있어요
                              </span>
                            )
                          ) : (
                            item.takeable &&
                            !data.mine && (
                              <AddButton
                                added={false}
                                name={item.name}
                                disabled={busy}
                                onClick={() => take.mutate({ key: itemKey, term, item })}
                              />
                            )
                          )}
                        </li>
                      );
                    })}
                  </LaneBox>
                );
              })}
            </Fold>
          );
        })}
        <p className="text-muted px-2 pt-1 text-[12.5px] leading-normal">
          없는 항목이 있는 학기와 지금 내 학기는 펼쳐서 보여줘요. 학기 이름을 누르면 접거나 펼 수
          있어요.
        </p>
      </div>
      {!data.mine && (
        <div className="border-surface-2 sticky bottom-[84px] z-[5] mt-auto flex gap-2 border-t bg-white px-5 py-3">
          <button
            type="button"
            aria-pressed={data.liked}
            onClick={() => mark.mutate({ kind: "liked", on: !data.liked })}
            className="bg-surface flex h-[52px] flex-1 items-center justify-center gap-[7px] rounded-[14px] text-[15px] font-bold transition-opacity duration-150 active:opacity-70"
          >
            <HeartIcon filled={data.liked} className={data.liked ? "text-danger" : undefined} />
            <span>좋아요</span>
            <span className="text-[13px] font-semibold tabular-nums">{data.liked_count}</span>
          </button>
          <button
            type="button"
            aria-pressed={data.saved}
            onClick={() => mark.mutate({ kind: "saved", on: !data.saved })}
            className="bg-primary flex h-[52px] flex-1 items-center justify-center gap-[7px] rounded-[14px] text-[15px] font-bold text-white transition-opacity duration-150 active:opacity-80"
          >
            <BookmarkIcon filled={data.saved} />
            <span>저장</span>
            <span className="text-[13px] font-semibold tabular-nums">{data.saved_count}</span>
          </button>
        </div>
      )}
    </div>
  );
}
