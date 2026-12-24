"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Image from "next/image";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { BottomBar } from "@/components/layout/BottomBar";
import { SubHeader } from "@/components/layout/SubHeader";
import { AddButton, Fold, LaneBox, laneRow, Spinner, type Lane } from "@/components/ui";
import { BackIcon, BookmarkIcon } from "@/components/ui/icons";
import { LoadError } from "@/components/ui/LoadError";
import { chatApi } from "@/features/chat/api";
import { refresh } from "@/features/chat/cache";
import { roadmapApi } from "@/features/roadmap/api";
import { useIsDesktop } from "@/hooks/useIsDesktop";
import { useRequireStudent } from "@/hooks/useRequireStudent";
import { errorMessage } from "@/lib/api";
import { queryKeys } from "@/lib/queryKeys";
import { useRoadmapStore } from "@/stores/roadmapStore";
import { toast } from "@/stores/toastStore";
import type { Marks, SeniorDetail, SeniorItem, SeniorTerm } from "@/types/seniors";
import { cn } from "@/utils/cn";
import { withEul } from "@/utils/korean";
import { seniorsApi } from "./api";
import { ProfileLinks } from "./components/links";
import { Badge, CardLine, comboOf, headOf } from "./components/parts";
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
          <LoadError error={error} />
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
  // 선배가 한마디에서 추천한 항목. 이름만 오므로 종류는 처음 나온 것으로 본다
  const picked = new Set(
    data.picks.flatMap((name) => {
      const first = data.terms.flatMap((t) => t.items).find((item) => item.name === name);
      return first ? [`${first.lane}-${first.name}`] : [];
    }),
  );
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

  // 새 로드맵을 고르러 왔을 때는 가져오기에 집중하게 채팅을 두지 않는다
  const canChat = data.chat && importing === null;
  const chat = useMutation({
    mutationFn: () => chatApi.open(data.id),
    onSuccess: ({ id }) => {
      void refresh(client, queryKeys.chatMe); // 첫 채팅방이면 이때부터 웹소켓을 연다
      router.push(`/my/chats/${id}?from=senior`);
    },
    onError: (e) => toast(errorMessage(e)),
  });

  const desktop = useIsDesktop();
  if (desktop) {
    // 데스크톱 (시안 8d-1): 위에 소개 카드, 아래에 학년별 네 칸. 저장과 가져오기는 오른쪽 위에 둔다
    return (
      <div data-wide className="flex flex-1 flex-col gap-[18px] px-7 pt-6 pb-7">
        <div className="flex min-h-10 items-center justify-between gap-4">
          <Link
            href="/roadmap/seniors"
            className="flex items-center gap-1.5 text-sm font-bold transition-opacity duration-150 hover:opacity-70"
          >
            <BackIcon size={18} />
            선배 로드맵
          </Link>
          {!data.mine && (
            <div className="flex gap-2">
              {importing !== null && (
                <button
                  type="button"
                  onClick={() => bring.mutate(importing)}
                  disabled={bring.isPending}
                  className="bg-primary press flex h-10 items-center rounded-xl px-4 text-[15px] font-bold text-white disabled:opacity-60"
                >
                  내 로드맵으로 가져오기
                </button>
              )}
              <button
                type="button"
                aria-pressed={data.saved}
                onClick={() => save.mutate(!data.saved)}
                className={cn(
                  "press flex h-10 items-center gap-[7px] rounded-xl px-4 text-[15px] font-bold",
                  importing === null && !canChat
                    ? "bg-primary text-white"
                    : "text-primary-strong bg-white",
                )}
              >
                <BookmarkIcon filled={data.saved} className="size-[18px]" />
                저장 <span className="tabular-nums">{data.saved_count}</span>
              </button>
              {canChat && (
                <button
                  type="button"
                  onClick={() => chat.mutate()}
                  disabled={chat.isPending}
                  className="bg-primary press flex h-10 items-center rounded-xl px-4 text-[15px] font-bold text-white disabled:opacity-60"
                >
                  채팅하기
                </button>
              )}
            </div>
          )}
        </div>
        <WideHead data={data} />
        <div className="flex items-baseline gap-2.5 px-1 pt-0.5">
          <h2 className="text-lg font-extrabold tracking-[-0.02em]">4년 로드맵</h2>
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
        <div className="grid auto-cols-[calc((100%-36px)/4)] grid-flow-col items-start gap-3 overflow-x-auto overscroll-x-contain pb-1">
          {[...new Set(data.terms.map((term) => term.year))].map((year) => (
            <section
              key={year}
              aria-label={`${year}학년`}
              className="border-line flex min-w-0 flex-col gap-1.5 rounded-[20px] border bg-white px-1 pt-3 pb-1"
            >
              <h3 className="px-2.5 py-1 text-lg font-extrabold tracking-[-0.03em]">{year}학년</h3>
              {data.terms
                .filter((term) => term.year === year)
                .map((term) => {
                  const key = keyOf(term);
                  return (
                    <div
                      key={key}
                      className={cn(
                        "flex flex-col gap-[5px] rounded-[14px] px-1.5 py-2",
                        term.current && "bg-term-now",
                      )}
                    >
                      <div className="flex min-h-7 items-center gap-1.5 px-1">
                        <span className="text-sm font-bold">{term.term}학기</span>
                        {term.current && (
                          <span className="bg-progress-soft text-progress-deep rounded-md px-1.5 py-0.5 text-[11px] font-bold">
                            수강 중
                          </span>
                        )}
                        <span className="text-muted ml-auto text-xs">{counts(term)}</span>
                      </div>
                      {term.items.map((item) => {
                        const itemKey = `${key}-${item.index}`;
                        const done = taken[itemKey];
                        const can = !data.mine && !item.have && item.takeable;
                        return (
                          <div
                            key={itemKey}
                            className={cn(
                              "bg-surface flex min-h-[34px] items-center gap-1.5 rounded-[9px] pl-2.5",
                              done || can ? "py-1 pr-[5px]" : "py-1.5 pr-[9px]",
                            )}
                          >
                            <span className="min-w-0 flex-1 text-[13px] leading-[1.3] font-semibold">
                              {item.name}
                              {picked.has(`${item.lane}-${item.name}`) && (
                                <span className="text-primary-strong pl-1.5 text-[11.5px] font-bold whitespace-nowrap">
                                  추천
                                </span>
                              )}
                            </span>
                            <ItemMark item={item} />
                            {done ? (
                              <button
                                type="button"
                                aria-label={`${item.name} 담은 것 되돌리기`}
                                disabled={busy}
                                onClick={() => undo({ key: itemKey, result: done })}
                                className="press bg-surface-2 text-muted flex h-[26px] flex-none items-center rounded-lg px-[9px] text-xs font-bold"
                              >
                                담음 ✓
                              </button>
                            ) : (
                              can && (
                                <button
                                  type="button"
                                  aria-label={`${item.name} 담기`}
                                  disabled={busy}
                                  onClick={() =>
                                    take({
                                      key: itemKey,
                                      id: data.id,
                                      at: { year: term.year, term: term.term, index: item.index },
                                    })
                                  }
                                  className="press bg-primary-soft text-primary-strong flex h-[26px] flex-none items-center rounded-lg px-[9px] text-xs font-bold"
                                >
                                  담기
                                </button>
                              )
                            )}
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
            </section>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col">
      <SubHeader title="선배 로드맵" backHref="/roadmap/seniors" />
      <DetailHead data={data} />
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
                              {picked.has(`${item.lane}-${item.name}`) && (
                                <span className="text-primary-strong pl-1.5 text-[12.5px] font-bold whitespace-nowrap">
                                  추천
                                </span>
                              )}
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
        <BottomBar>
          <button
            type="button"
            aria-pressed={data.saved}
            onClick={() => save.mutate(!data.saved)}
            className={cn(
              "press flex h-14 items-center justify-center gap-[7px] rounded-2xl text-[15px] font-bold",
              importing === null && !canChat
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
              className="bg-primary press flex h-14 flex-1 items-center justify-center rounded-2xl text-[15px] font-bold text-white disabled:opacity-60"
            >
              내 로드맵으로 가져오기
            </button>
          )}
          {canChat && (
            <button
              type="button"
              onClick={() => chat.mutate()}
              disabled={chat.isPending}
              className="bg-primary press flex h-14 flex-1 items-center justify-center rounded-2xl text-[15px] font-bold text-white disabled:opacity-60"
            >
              채팅하기
            </button>
          )}
        </BottomBar>
      )}
    </div>
  );
}

/** 4c 머리말: 상상부기, 하는 일, 누구인지, 링크, 선배의 한마디, 트랙과 추천. */
function DetailHead({ data }: { data: SeniorDetail }) {
  const { title, who } = headOf(data);
  return (
    <div className="flex flex-col px-5 pt-2.5">
      <div className="flex items-center gap-3">
        <Image
          src="/sangsang-bugi-avatar.png"
          alt=""
          width={56}
          height={56}
          className="size-14 flex-none rounded-full object-cover"
        />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h1 className="text-[23px] leading-[1.3] font-extrabold tracking-[-0.035em] break-keep">
            {title}
          </h1>
          {who && <span className="text-muted text-sm">{who}</span>}
        </span>
        <ProfileLinks links={data.links} />
      </div>
      {data.word && (
        <div className="bg-bubble relative mt-4 flex flex-col gap-[5px] rounded-[18px] px-[18px] pt-4 pb-[17px]">
          <span
            aria-hidden="true"
            className="bg-bubble absolute -top-[7px] left-[21px] size-[15px] rotate-45 rounded-tl-[3px]"
          />
          <span className="text-primary-strong text-[13px] font-bold">선배의 한마디</span>
          <p className="text-bubble-ink text-lg leading-normal font-extrabold tracking-[-0.025em] text-pretty break-keep">
            {data.word}
          </p>
        </div>
      )}
      <dl className="flex flex-col gap-1.5 px-1 pt-4">
        <CardLine label="트랙">{comboOf(data.tracks)}</CardLine>
        {data.picks.length > 0 && (
          <CardLine label="추천">
            {data.picks.map((name) => (
              <span key={name} className="block">
                {name}
              </span>
            ))}
          </CardLine>
        )}
      </dl>
    </div>
  );
}

/** 줄 오른쪽의 표시: 과목은 성적(공개했을 때), 그 밖은 종류. */
function ItemMark({ item }: { item: SeniorItem }) {
  if (item.lane !== "교과") {
    return (
      <span
        className={cn(
          "flex-none rounded-full px-[7px] py-[3px] text-[11px] leading-none font-bold",
          item.lane === "자격증"
            ? "bg-success-soft text-success-deep"
            : item.lane === "비교과"
              ? "bg-progress-soft text-progress-deep"
              : "bg-surface-2 text-lane-outside",
        )}
      >
        {item.lane}
      </span>
    );
  }
  if (!item.grade) return null;
  return (
    <span className="text-primary-strong flex-none text-xs font-bold tabular-nums">
      {item.grade}
    </span>
  );
}

/** 데스크톱의 소개 카드 (시안 8d-1): 왼쪽에 누구인지와 한마디, 오른쪽에 추천 과목·활동. */
function WideHead({ data }: { data: SeniorDetail }) {
  const { title, who } = headOf(data);
  // 추천은 이름만 오므로, 선배가 그것을 한 학기는 로드맵에서 찾는다
  const picks = data.picks.map((name) => {
    const term = data.terms.find((t) => t.items.some((item) => item.name === name));
    return { name, when: term ? `${term.year}학년 ${term.term}학기` : "" };
  });
  return (
    <div
      className={cn(
        "grid items-start gap-7 rounded-[22px] bg-white px-6 py-[22px]",
        picks.length > 0 && "grid-cols-[minmax(0,1fr)_330px]",
      )}
    >
      <div className="flex min-w-0 flex-col gap-[18px]">
        <div className="flex items-center gap-3.5">
          <Image
            src="/sangsang-bugi-avatar.png"
            alt=""
            width={64}
            height={64}
            className="size-16 flex-none rounded-full object-cover"
          />
          <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
            <h1 className="text-[27px] leading-tight font-extrabold tracking-[-0.035em] break-keep">
              {title}
            </h1>
            <span className="text-muted text-[15px]">
              {[who, comboOf(data.tracks)].filter(Boolean).join(" · ")}
            </span>
          </span>
          <ProfileLinks links={data.links} />
        </div>
        {data.word && (
          <div className="bg-bubble relative flex flex-col gap-1 rounded-[18px] px-5 pt-4 pb-[17px]">
            <span
              aria-hidden="true"
              className="bg-bubble absolute -top-[7px] left-6 size-[15px] rotate-45 rounded-tl-[3px]"
            />
            <span className="text-primary-strong text-[13px] font-bold">선배의 한마디</span>
            <p className="text-bubble-ink text-[19px] leading-normal font-extrabold tracking-[-0.025em] text-pretty break-keep">
              {data.word}
            </p>
          </div>
        )}
      </div>
      {picks.length > 0 && (
        <div className="flex flex-col gap-3.5">
          <h2 className="text-muted flex min-h-9 items-center text-sm font-bold">추천 과목·활동</h2>
          <ul className="flex flex-col gap-2">
            {picks.map((pick) => (
              <li
                key={pick.name}
                className="bg-surface flex min-h-[46px] items-center gap-2 rounded-xl py-1.5 pr-3.5 pl-3.5"
              >
                <span className="min-w-0 flex-1 text-[15px] font-bold break-keep">{pick.name}</span>
                <span className="text-muted flex-none text-[13px]">{pick.when}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
