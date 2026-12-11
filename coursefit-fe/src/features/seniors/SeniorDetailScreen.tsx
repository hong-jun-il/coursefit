"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { roadmapApi } from "@/features/roadmap/api";
import { SubHeader } from "@/components/layout/SubHeader";
import { AddButton, Fold, LaneBox, laneRow, Notice, Spinner, type Lane } from "@/components/ui";
import { useRequireStudent } from "@/hooks/useRequireStudent";
import { errorMessage } from "@/lib/api";
import { queryKeys } from "@/lib/queryKeys";
import { useRoadmapStore } from "@/stores/roadmapStore";
import { toast } from "@/stores/toastStore";
import type { Marks, SeniorDetail, SeniorTerm } from "@/types/seniors";
import { cn } from "@/utils/cn";
import { withEul } from "@/utils/korean";
import { seniorsApi } from "./api";
import { ProfileLinks } from "./components/links";
import { Badge, BookmarkIcon, CareerChips, comboOf } from "./components/parts";
import { useSavedToast } from "./useSavedToast";
import { useTake } from "./useTake";

const ORDER: Lane[] = ["교과", "비교과", "자격증", "교외"];
const keyOf = (term: { year: number; term: number }) => `${term.year}-${term.term}`;

const orderOf = (term: { year: number; term: number }) => term.year * 2 + term.term;

/** 지금 내 학기부터 앞으로 남은 학기. 처음에 이 학기들만 펼치고, 첫 번째로 스크롤한다. */
function ahead(data: SeniorDetail): SeniorTerm[] {
  return data.terms.filter((t) => orderOf(t) >= orderOf(data.me));
}

/** 접힌 학기의 한 줄: "교과 5 · 활동 1" */
function counts(term: SeniorTerm): string {
  const parts = [
    term.courses > 0 && `교과 ${term.courses}`,
    term.activities > 0 && `활동 ${term.activities}`,
  ];
  return parts.filter(Boolean).join(" · ");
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
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set(ahead(data).map(keyOf)));
  // 들어오면 지금 내 학기로 스크롤한다. 첫 학기면 옮길 것이 없다
  const [startKey] = useState(() => {
    const first = ahead(data)[0];
    return first && first !== data.terms[0] ? keyOf(first) : null;
  });
  const startRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    startRef.current?.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "start" });
  }, []);
  const { taken, busy, take, undo } = useTake();
  const toggle = (key: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (!next.delete(key)) next.add(key);
      return next;
    });

  const showSaved = useSavedToast();
  const save = useMutation({
    mutationFn: (on: boolean) => seniorsApi.save(data.id, on),
    // 누르자마자 바꾸고, 실패하면 되돌린다
    onMutate: async (on) => {
      await client.cancelQueries({ queryKey: queryKeys.senior(data.id) });
      const before = client.getQueryData<SeniorDetail>(queryKeys.senior(data.id));
      client.setQueryData<SeniorDetail>(queryKeys.senior(data.id), (view) =>
        view
          ? { ...view, saved: on, saved_count: Math.max(0, view.saved_count + (on ? 1 : -1)) }
          : view,
      );
      return { before };
    },
    onError: (e, _on, context) => {
      if (context?.before) client.setQueryData(queryKeys.senior(data.id), context.before);
      toast(errorMessage(e));
    },
    onSuccess: (marks: Marks) => {
      showSaved(marks.saved);
      client.setQueryData<SeniorDetail>(queryKeys.senior(data.id), (view) =>
        view ? { ...view, saved: marks.saved, saved_count: marks.saved_count } : view,
      );
    },
    onSettled: () => {
      client.invalidateQueries({ queryKey: ["seniors", "ranking"] });
      client.invalidateQueries({ queryKey: queryKeys.seniorSaved });
    },
  });

  // 새 로드맵을 만들다가 고르러 왔으면, 이 로드맵을 가져와 새 로드맵을 만든다
  const router = useRouter();
  const importing = useRoadmapStore((state) => state.importing);
  const setImporting = useRoadmapStore((state) => state.setImporting);
  const select = useRoadmapStore((state) => state.select);
  const bring = useMutation({
    mutationFn: (name: string) => roadmapApi.create({ name, source: "senior", shared_id: data.id }),
    onSuccess: ({ id, name }) => {
      setImporting(null);
      select(id);
      client.invalidateQueries({ queryKey: queryKeys.roadmap });
      client.invalidateQueries({ queryKey: queryKeys.shareSettings });
      toast(`${withEul(name)} 만들었어요`);
      router.push("/roadmap");
    },
    onError: (e) => toast(errorMessage(e)),
  });

  return (
    <div className="flex flex-1 flex-col">
      <SubHeader title="선배 로드맵" backHref="/roadmap/seniors" />
      <div className="flex flex-col gap-2 px-6 pt-2.5">
        <h1 className="text-2xl leading-[1.35] font-extrabold tracking-[-0.03em] break-keep">
          {comboOf(data.tracks)}
        </h1>
        <CareerChips card={data} large />
        <ProfileLinks links={data.links} />
      </div>
      <div className="flex flex-col gap-2 px-4 pt-5 pb-2">
        <div className="px-2 pb-1">
          <span className="text-muted text-sm">
            {data.mine ? (
              "내가 공개한 로드맵이에요"
            ) : (
              <>
                담을 거리 <b className="text-ink">{data.takeable}개</b>
              </>
            )}
          </span>
        </div>
        {data.terms.map((term) => {
          const key = keyOf(term);
          const isOpen = open.has(key);
          return (
            <div
              key={key}
              ref={key === startKey ? startRef : undefined}
              className="scroll-mt-[52px]"
            >
              <Fold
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
                          <Badge>수강 중</Badge>
                        ) : (
                          <span className="text-primary-strong text-[11.5px] font-bold">
                            수강 중
                          </span>
                        ))}
                      {!term.current && term.takeable > 0 && !data.mine && (
                        <Badge>담을 거리 {term.takeable}</Badge>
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
                                onClick={() => undo({ key: itemKey, result: done })}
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
                                  onClick={() =>
                                    take({
                                      key: itemKey,
                                      id: data.id,
                                      at: { year: term.year, term: term.term, index: item.index },
                                    })
                                  }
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
            </div>
          );
        })}
      </div>
      {!data.mine && (
        <div className="border-surface-2 sticky bottom-[84px] z-[5] mt-auto flex gap-2 border-t bg-white px-5 py-3">
          <button
            type="button"
            aria-pressed={data.saved}
            onClick={() => save.mutate(!data.saved)}
            className={cn(
              "flex h-[52px] items-center justify-center gap-[7px] rounded-[14px] text-[15px] font-bold transition-opacity duration-150 active:opacity-80",
              importing === null
                ? "bg-primary flex-1 text-white"
                : "bg-surface text-primary-strong flex-none px-4",
            )}
          >
            <BookmarkIcon filled={data.saved} />
            <span>저장</span>
            <span className="text-[13px] font-semibold tabular-nums">{data.saved_count}</span>
          </button>
          {importing !== null && (
            <button
              type="button"
              onClick={() => bring.mutate(importing)}
              disabled={bring.isPending}
              className="bg-primary flex h-[52px] flex-1 items-center justify-center rounded-[14px] text-[15px] font-bold text-white transition-opacity duration-150 active:opacity-80 disabled:opacity-60"
            >
              내 로드맵으로 가져오기
            </button>
          )}
        </div>
      )}
    </div>
  );
}
