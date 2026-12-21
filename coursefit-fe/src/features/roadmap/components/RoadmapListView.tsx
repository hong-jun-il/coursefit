"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { motion } from "motion/react";
import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Chevron, Intro, Rise } from "@/components/ui";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { AnimatePresence } from "@/components/ui/motion";
import { useIsDesktop } from "@/hooks/useIsDesktop";
import { errorMessage } from "@/lib/api";
import { queryKeys } from "@/lib/queryKeys";
import { useRoadmapStore } from "@/stores/roadmapStore";
import { toast } from "@/stores/toastStore";
import type { MainRoadmap, RoadmapBrief, RoadmapItem, RoadmapTerm, TermAt } from "@/types/roadmap";
import { cn } from "@/utils/cn";
import { credits } from "@/utils/format";
import { shortUnitName, withEul } from "@/utils/korean";
import { roadmapApi } from "../api";
import { AddPanel, addPanelSheet, addTitle, type TabId } from "./AddPanel";
import { KmoocAdd } from "./add/KmoocAdd";
import { creditSheet, RecognitionEdit, type CreditTarget } from "./add/RecognitionTab";
import { MdChip, MdDetail, MdPick, mdSheet } from "./MdSheets";
import { MainTag, termName } from "./parts";
import { missingCount, RequirementDock, RequirementPanel } from "./RequirementDock";
import { RetrySheet } from "./RetrySheet";
import { CreateRoadmap, RenameRoadmap, RoadmapList } from "./RoadmapSheets";
import { TermDetail, termDetailSheet } from "./TermDetail";
import { TermFold } from "./TermFold";
import { YearBoard } from "./YearBoard";

/** 데스크톱의 위쪽 단추 줄 (시안 8b) */
const toolShape =
  "press flex h-10 flex-none items-center rounded-xl border px-3.5 text-sm font-bold whitespace-nowrap";
const toolButton = `${toolShape} border-primary-line text-primary-strong bg-white`;

function CapIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M22 9 12 5 2 9l10 4 10-4v6" />
      <path d="M6 10.6V16a6 3 0 0 0 12 0v-5.4" />
    </svg>
  );
}

const keyOf = (term: TermAt) => `${term.year}-${term.term}`;

/** 문서 맨 위에서 이 요소까지의 거리. 스크롤해도 달라지지 않는다. */
const topOf = (element: Element) => element.getBoundingClientRect().top + window.scrollY;

/** 처음에는 이번 학기와 바로 다음에 올 학기만 펼쳐 둔다. */
function initialOpen(terms: RoadmapTerm[]): ReadonlySet<string> {
  const current = terms.find((term) => term.state === "current");
  const next = terms.find((term) => term.state === "planned");
  return new Set([current, next].filter((term) => term !== undefined).map(keyOf));
}

/** 로드맵을 바꾸거나 관리하는 시트. MD를 고르거나(md-pick) 고른 MD를 보는(md-detail) 시트도 여기서 연다 */
type Panel =
  | { view: "list" | "create" | "md-pick" | "md-detail" }
  | { view: "rename" | "delete"; roadmap: RoadmapBrief }
  | null;

const PANEL_LABEL = {
  list: "내 로드맵",
  create: "새 로드맵",
  rename: "이름 변경",
  "md-pick": "MD 고르기",
  "md-detail": "MD",
};

/**
 * 학기의 시트. 담기는 학기 줄에서 바로 열거나(list), 열려 있는 학기 상세에서 넘어간다(detail).
 * 담기의 학점 인정 탭에서 과정을 고르면 같은 시트에서 학점 고르기(credit)로 넘어간다. tab은 담기로 돌아올 때 열 탭이다.
 */
type Sheet = {
  key: string;
  view: "detail" | "add" | "credit";
  from: "list" | "detail";
  tab?: TabId;
  credit?: CreditTarget;
};

/** 3a-2 내 로드맵: 학기를 접고 펴는 목록. 펼친 학기는 교과, 비교과, 자격증, 교외 활동 상자로 나뉜다. */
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
  // 데스크톱에서는 여덟 학기를 학년별 네 칸에 모두 펼쳐 둔다 (시안 8b)
  const desktop = useIsDesktop();
  // 데스크톱에서 "졸업요건" 단추 아래에 띄우는 카드
  const [reqOpen, setReqOpen] = useState(false);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  // 방금 추가한 학기. 다시 받은 목록에 나타나면 펼쳐서 파란 테두리로 보여준다
  const [fresh, setFresh] = useState<string | null>(null);
  const client = useQueryClient();
  const refetch = () => {
    client.invalidateQueries({ queryKey: queryKeys.home });
    return client.invalidateQueries({ queryKey: queryKeys.roadmap });
  };
  // "학기 추가" 버튼, 그리고 누른 순간 그 버튼이 문서의 어디에 있었는지
  const addButton = useRef<HTMLButtonElement>(null);
  const addedFrom = useRef<number | null>(null);
  const addTerm = useMutation({
    mutationFn: () => roadmapApi.addTerm(data.id),
    onSuccess: (added) => {
      const key = keyOf(added);
      setFresh(key);
      setOpen((prev) => new Set(prev).add(key));
      return refetch(); // 새 학기가 화면에 나올 때까지 버튼을 다시 누르지 못하게 한다
    },
    onError: (error) => {
      addedFrom.current = null;
      toast(errorMessage(error));
    },
  });
  // 새 학기가 버튼 위에 끼어들어 버튼이 밀려난 만큼 함께 스크롤해서, 버튼이 화면의 같은 자리에 남게 한다
  useLayoutEffect(() => {
    if (addedFrom.current === null || !addButton.current) return;
    const pushed = topOf(addButton.current) - addedFrom.current;
    addedFrom.current = null;
    window.scrollBy({ top: pushed, behavior: "instant" });
  }, [terms.length]);
  // 지울지 묻고 있는 학기
  const [deleting, setDeleting] = useState<TermAt | null>(null);
  const removeTerm = useMutation({
    mutationFn: (at: TermAt) => roadmapApi.removeTerm({ ...at, roadmap_id: data.id }),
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
  // 다시 담을 학기를 고르고 있는, 지난 학기에 못 들은 과목
  const [retrying, setRetrying] = useState<RoadmapItem | null>(null);
  const [panel, setPanel] = useState<Panel>(null);
  const closePanel = () => setPanel(null);
  const select = useRoadmapStore((state) => state.select);
  // 대표를 바꾸면 홈, 공개 내용, 선배와 견준 것이 모두 달라진다
  const refetchAll = () => {
    refetch();
    client.invalidateQueries({ queryKey: queryKeys.seniors });
  };
  const setMain = useMutation({
    mutationFn: roadmapApi.setMain,
    onSuccess: () => {
      toast("대표 로드맵을 변경했어요");
      refetchAll();
    },
    onError: (error) => toast(errorMessage(error)),
  });
  const remove = useMutation({
    mutationFn: roadmapApi.remove,
    onSuccess: (_ok, id) => {
      if (id === data.id) select(null);
      closePanel();
      refetchAll();
    },
    onError: (error) => {
      closePanel();
      toast(errorMessage(error));
    },
  });
  // 서버에서 다시 받은 값으로 열려 있는 학기를 찾는다 (담거나 빼면 내용이 바뀐다)
  const shown = sheet ? terms.find((term) => keyOf(term) === sheet.key) : undefined;

  const toggle = (key: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  const closeSheet = () => setSheet(null);
  // 떠난 화면은 숨겨진 채로 남으므로, 시트에서 다른 화면으로 갔다가 돌아왔을 때 열려 있지 않게 닫아 둔다
  useEffect(() => () => setSheet(null), []);

  // 들어올 때마다 이번 학기가 보이는 자리에서 시작한다. 지난 학기가 없으면 이미 맨 앞이라 옮길 것이 없다
  const nowRef = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    // 화면을 옮기면 Next.js가 같은 때에 맨 위로 올린다. 그 뒤, 화면에 그려지기 전에 옮긴다
    queueMicrotask(() => {
      if (!nowRef.current) return;
      // 위에 12px을 남긴다. 등장 효과를 틀면 카드가 12px 아래에서 시작하므로 그만큼 더 뺀다
      const top = topOf(nowRef.current) - (intro ? 24 : 12);
      window.scrollTo({ top, behavior: "instant" });
    });
  }, [intro]);

  const missing = missingCount(data.requirements);
  const trackChips = (
    <ul className="flex flex-wrap gap-1.5">
      {tracks.map((track, i) => (
        <li
          key={track.id}
          className="bg-primary-soft text-primary-strong rounded-lg px-[9px] py-[5px] text-[12.5px] font-bold whitespace-nowrap"
        >
          {/* 트랙이 하나뿐이면(심화전공) 순서를 붙이지 않는다 */}
          {tracks.length > 1 && `${i + 1}트랙 `}
          {shortUnitName(track.name)}
        </li>
      ))}
      <li className="flex">
        <MdChip md={data.md} onOpen={() => setPanel({ view: data.md ? "md-detail" : "md-pick" })} />
      </li>
    </ul>
  );
  const groups = [
    { title: "지난 학기", terms: terms.filter((term) => term.state === "done") },
    { title: "이번 학기와 남은 학기", terms: terms.filter((term) => term.state !== "done") },
  ].filter((group) => group.terms.length > 0);

  return (
    <div data-wide className="flex flex-1 flex-col">
      <Intro play={intro} className="flex flex-1 flex-col">
        <div className="flex items-center gap-2 px-5 pt-3 lg:gap-2.5 lg:px-7 lg:pt-6">
          <h1 className="min-w-0 text-2xl font-extrabold tracking-[-0.03em]">
            <button
              type="button"
              aria-haspopup="dialog"
              aria-label={`${data.name}, 다른 로드맵 보기`}
              onClick={() => setPanel({ view: "list" })}
              className="flex min-h-11 max-w-full items-center gap-1 transition-opacity duration-150 active:opacity-60 lg:min-h-10"
            >
              <span className="truncate">{data.name}</span>
              <Chevron size={20} className="flex-none" />
            </button>
          </h1>
          {data.main && <MainTag />}
          {/* 데스크톱에서는 트랙이 이름 옆에 오고, 오른쪽에 단추가 모인다 (시안 8b) */}
          {desktop ? (
            <>
              <div className="ml-1.5 min-w-0">{trackChips}</div>
              <div className="ml-auto flex flex-none gap-2">
                <div className="relative flex">
                  <button
                    type="button"
                    aria-haspopup="dialog"
                    aria-expanded={reqOpen}
                    onClick={() => setReqOpen((prev) => !prev)}
                    className={cn(
                      toolShape,
                      "gap-1.5",
                      reqOpen
                        ? "border-primary bg-primary text-white"
                        : "border-primary-line text-primary-strong bg-white",
                    )}
                  >
                    <CapIcon />
                    졸업요건
                    {/* 열어도 단추의 너비가 그대로여야 옆의 단추들이 밀리지 않는다 */}
                    {missing > 0 && (
                      <span
                        className={cn(
                          "flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-[5px] text-[11px] font-extrabold transition-colors duration-200",
                          reqOpen ? "text-primary bg-white" : "bg-danger text-white",
                        )}
                      >
                        {missing}
                      </span>
                    )}
                  </button>
                  {/* 옆 칸으로 열면 학년 칸이 좁아져서, 단추 바로 아래에 카드로 띄운다 (2026-12-18) */}
                  <AnimatePresence>
                    {reqOpen && (
                      <motion.div
                        key="requirements"
                        exit={{ opacity: 0, transition: { duration: 0.1 } }}
                      >
                        <button
                          type="button"
                          tabIndex={-1}
                          aria-hidden="true"
                          onClick={() => setReqOpen(false)}
                          className="fixed inset-0 z-10 cursor-default"
                        />
                        <motion.div
                          initial={{ opacity: 0, scale: 0.96, y: -6 }}
                          animate={{ opacity: 1, scale: 1, y: 0 }}
                          transition={{ duration: 0.18, ease: "easeOut" }}
                          onKeyDown={(event) => event.key === "Escape" && setReqOpen(false)}
                          className="absolute top-full left-0 z-20 mt-2 w-[360px] origin-top-left rounded-[22px] shadow-[0_0_0_1px_var(--color-surface-2),0_16px_40px_rgba(23,25,28,.18)]"
                        >
                          <RequirementPanel
                            groups={data.requirements}
                            roadmapName={data.name}
                            onClose={() => setReqOpen(false)}
                          />
                        </motion.div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
                <Link href="/roadmap/track-change" className={toolButton}>
                  트랙 바꿔보기
                </Link>
                <button
                  type="button"
                  onClick={() => addTerm.mutate()}
                  disabled={addTerm.isPending}
                  className={cn(toolButton, "disabled:opacity-50")}
                >
                  + 학기 추가
                </button>
                <Link href="/roadmap/seniors" className={toolButton}>
                  선배 로드맵 ›
                </Link>
              </div>
            </>
          ) : (
            <Link
              href="/roadmap/seniors"
              className="border-primary-line text-primary-strong press ml-auto flex min-h-11 flex-none items-center gap-1 rounded-xl border px-3 text-[13.5px] font-bold"
            >
              선배 로드맵 ›
            </Link>
          )}
        </div>
        <div className="text-muted flex flex-col gap-2 px-5 pt-1.5 text-sm lg:px-7 lg:pt-1">
          {!desktop && trackChips}
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 whitespace-nowrap">
            <span>
              평점{" "}
              <b className="text-ink text-base">
                {summary.gpa !== null ? summary.gpa.toFixed(2) : "-"}
              </b>{" "}
              / {summary.gpa_max}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              이수{" "}
              <b className="text-ink text-base">{credits(summary.earned + summary.in_progress)}</b>{" "}
              / {summary.required}학점
            </span>
            {/* 공개는 늘 대표 로드맵 하나만 된다 */}
            {data.main && (
              <span className="lg:ml-auto">
                <ShareBadge shared={data.shared} />
              </span>
            )}
          </div>
        </div>
        <div className="flex flex-col gap-2 px-4 pt-4 pb-2 lg:px-7 lg:pt-[18px] lg:pb-7">
          {desktop ? (
            <YearBoard
              years={data.years}
              fresh={fresh}
              keyOf={keyOf}
              onAdd={(term) => setSheet({ key: keyOf(term), view: "add", from: "list" })}
              onDetail={(term) => setSheet({ key: keyOf(term), view: "detail", from: "detail" })}
              onRetry={setRetrying}
              onDelete={(term) => setDeleting({ year: term.year, term: term.term })}
            />
          ) : (
            groups.map((group, i) => (
              <Rise key={group.title}>
                <section ref={i > 0 ? nowRef : undefined} className="flex flex-col gap-2">
                  <h2
                    className={cn(
                      "text-muted px-1.5 text-[13.5px] font-bold",
                      i > 0 && "pt-3.5 pb-0.5",
                    )}
                  >
                    {group.title}
                  </h2>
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
                        onRetry={setRetrying}
                        fresh={fresh === key}
                        onDelete={() => setDeleting({ year: term.year, term: term.term })}
                      />
                    );
                  })}
                </section>
              </Rise>
            ))
          )}
          {/* 4학년 2학기 뒤에 더 다닐 학기는 학생이 직접 추가한다. 데스크톱에서는 위쪽 단추 줄에 있다 */}
          <button
            ref={addButton}
            type="button"
            onClick={(event) => {
              addedFrom.current = topOf(event.currentTarget);
              addTerm.mutate();
            }}
            disabled={addTerm.isPending}
            className="border-line-dash text-primary-strong press flex min-h-[52px] items-center justify-center gap-1.5 rounded-[14px] border-[1.5px] border-dashed text-[14.5px] font-bold disabled:opacity-50 lg:hidden"
          >
            <span aria-hidden="true" className="text-lg leading-none">
              +
            </span>
            학기 추가
          </button>
        </div>
        <div className="mx-5 mt-auto pt-3.5 pb-2 lg:hidden">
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
      {/*
        학사모 버튼: 하단 네브바 바로 위에 붙는다. 화면 바닥에 고정(fixed)하지 않고 네브바 높이만큼 띄워 붙여(sticky),
        끝까지 내려 네브바가 화면 틀의 아래 여백만큼 올라와도 가려지지 않는다. 시트(z-30)보다 아래에 둔다.
        네브바 높이는 58px에 아래 여백(26px 또는 기기의 안전 영역)을 더한 값이다 (BottomNav).
      */}
      <div className="pointer-events-none sticky bottom-[calc(58px+max(26px,env(safe-area-inset-bottom)))] z-[6] h-0 lg:hidden">
        {/* 버튼과 펼친 카드가 놓이는 자리: 네브바 위로 화면 높이만큼 */}
        <div className="absolute inset-x-0 bottom-0 h-[calc(100dvh-58px-max(26px,env(safe-area-inset-bottom)))]">
          <RequirementDock groups={data.requirements} roadmapName={data.name} />
        </div>
      </div>
      {/* 시트는 화면 전체를 덮으므로 등장 효과의 틀 밖에 둔다 */}
      <AnimatePresence>
        {shown && sheet && (
          <BottomSheet
            key={`term-${sheet.key}`}
            label={sheet.view === "detail" ? termName(shown) : addTitle(shown)}
            view={sheet.view}
            onClose={closeSheet}
            // 데스크톱의 담기는 이 학기에 든 것과 담을 것을 두 칸으로 나눠 넓게 띄운다
            large={sheet.view === "add"}
            // 학기 상세는 과목 줄마다 학점과 빼기가 붙어 있어 데스크톱에서 조금 넓게 띄운다
            wide={sheet.view === "detail"}
            className={
              sheet.view === "add"
                ? addPanelSheet
                : sheet.view === "credit"
                  ? sheet.credit?.kind === "online"
                    ? addPanelSheet
                    : creditSheet
                  : termDetailSheet
            }
          >
            {sheet.view === "credit" && sheet.credit ? (
              sheet.credit.kind === "program" ? (
                <RecognitionEdit
                  roadmapId={data.id}
                  term={shown}
                  group={sheet.credit.group}
                  program={sheet.credit.program}
                  onDone={() => setSheet({ ...sheet, view: "add", tab: "recognition" })}
                />
              ) : (
                <KmoocAdd
                  roadmapId={data.id}
                  term={shown}
                  title={`${sheet.credit.group.name} 강좌 담기`}
                  onBack={() => setSheet({ ...sheet, view: "add", tab: "recognition" })}
                  onClose={closeSheet}
                />
              )
            ) : sheet.view !== "detail" ? (
              <AddPanel
                roadmapId={data.id}
                term={shown}
                onClose={closeSheet}
                onBack={
                  sheet.from === "detail" ? () => setSheet({ ...sheet, view: "detail" }) : undefined
                }
                initialTab={sheet.tab}
                onTab={(tab) => setSheet({ ...sheet, tab })}
                onCredit={(credit) => setSheet({ ...sheet, view: "credit", credit })}
              />
            ) : (
              <TermDetail
                roadmapId={data.id}
                term={shown}
                onClose={closeSheet}
                onAdd={() => setSheet({ ...sheet, view: "add" })}
              />
            )}
          </BottomSheet>
        )}
        {retrying && (
          <BottomSheet
            key="retry"
            label={`${withEul(retrying.name)} 담을 학기`}
            onClose={() => setRetrying(null)}
          >
            <RetrySheet
              roadmapId={data.id}
              item={retrying}
              onDone={(term) => {
                setRetrying(null);
                setOpen((prev) => new Set(prev).add(keyOf(term)));
                toast(`${termName(term)}에 담았어요`);
              }}
            />
          </BottomSheet>
        )}
        {deleting && (
          <ConfirmDialog
            key="delete-term"
            title={`${termName(deleting)}를 삭제할까요?`}
            body="담아 둔 과목과 활동도 모두 사라져요."
            confirmLabel="학기 삭제"
            pending={removeTerm.isPending}
            onConfirm={() => removeTerm.mutate(deleting)}
            onClose={() => setDeleting(null)}
          />
        )}
        {panel && panel.view !== "delete" && (
          <BottomSheet
            key="panel"
            label={PANEL_LABEL[panel.view]}
            view={panel.view}
            onClose={closePanel}
            className={panel.view.startsWith("md-") ? mdSheet(panel.view) : undefined}
          >
            {panel.view === "md-pick" && (
              <MdPick roadmapId={data.id} current={data.md?.id ?? null} onClose={closePanel} />
            )}
            {panel.view === "md-detail" && data.md && (
              <MdDetail roadmapId={data.id} md={data.md} onClose={closePanel} />
            )}
            {panel.view === "list" && (
              <RoadmapList
                data={data}
                onSelect={(id) => {
                  closePanel();
                  select(id);
                  if (id !== data.id) toast("로드맵을 변경했어요");
                }}
                onCreate={() => setPanel({ view: "create" })}
                onMain={(id) => {
                  select(data.id); // 대표가 바뀌어도 보고 있던 로드맵을 그대로 본다
                  setMain.mutate(id);
                }}
                onRename={(roadmap) => setPanel({ view: "rename", roadmap })}
                onDelete={(roadmap) => setPanel({ view: "delete", roadmap })}
              />
            )}
            {panel.view === "create" && (
              <CreateRoadmap
                data={data}
                onBack={() => setPanel({ view: "list" })}
                onClose={closePanel}
              />
            )}
            {panel.view === "rename" && (
              <RenameRoadmap
                roadmap={panel.roadmap}
                onBack={() => setPanel({ view: "list" })}
                onClose={closePanel}
              />
            )}
          </BottomSheet>
        )}
        {panel?.view === "delete" && (
          <ConfirmDialog
            key="delete-roadmap"
            title={`${withEul(panel.roadmap.name)} 삭제할까요?`}
            body="담아 둔 계획이 모두 사라져요."
            confirmLabel="삭제"
            pending={remove.isPending}
            onConfirm={() => remove.mutate(panel.roadmap.id)}
            onClose={closePanel}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

/** 내 로드맵의 공개 상태. 누르면 공개 설정으로 간다. */
function ShareBadge({ shared }: { shared: boolean }) {
  return (
    <Link
      href="/roadmap/publish?from=roadmap"
      aria-label={`로드맵 ${shared ? "공개 중" : "비공개"}, 공개 설정 열기`}
      className={cn(
        // 보이는 크기는 시안대로 두고 눌리는 곳만 넓힌다
        "press relative ml-auto flex min-h-8 flex-none items-center gap-1 rounded-[9px] pr-1 pl-2.5 text-[13px] font-bold after:absolute after:-inset-x-1 after:-inset-y-1.5",
        shared ? "bg-success-soft text-success-deep" : "bg-surface",
      )}
    >
      {/* 공개 중이면 열린 자물쇠, 비공개면 닫힌 자물쇠 */}
      <svg
        width="13"
        height="13"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap={shared ? "round" : undefined}
        aria-hidden="true"
        className="flex-none"
      >
        <rect x="5" y="10.5" width="14" height="10" rx="2" />
        <path
          d={shared ? "M8.5 10.5V7.5a3.5 3.5 0 0 1 6.8-1.2" : "M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"}
        />
      </svg>
      {shared ? "공개 중" : "비공개"}
      <span aria-hidden="true" className="text-[15px] font-semibold">
        ›
      </span>
    </Link>
  );
}
