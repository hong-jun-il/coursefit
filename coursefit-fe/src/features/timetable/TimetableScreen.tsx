"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useState } from "react";
import { BottomBar } from "@/components/layout/BottomBar";
import { Button, Spinner } from "@/components/ui";
import { Chevron } from "@/components/ui/Chevron";
import { CloseIcon } from "@/components/ui/icons";
import { LoadError } from "@/components/ui/LoadError";
import { useIsDesktop } from "@/hooks/useIsDesktop";
import { useRequireStudent } from "@/hooks/useRequireStudent";
import { errorMessage } from "@/lib/api";
import { queryKeys } from "@/lib/queryKeys";
import { toast } from "@/stores/toastStore";
import type { TimetableSection, TimetableView } from "@/types/timetable";
import { cn } from "@/utils/cn";
import { withEul } from "@/utils/korean";
import { timetableApi } from "./api";
import { FindPanel } from "./components/FindPanel";
import { FindSheet, half, LOW } from "./components/FindSheet";
import { PickSheet, pickQuery } from "./components/PickSheet";
import { RemoveDialog } from "./components/RemoveDialog";
import { noTimeLabel } from "./components/SectionRows";
import { toneClass, WeekGrid, type Block } from "./components/WeekGrid";
import { useTimetableEdit } from "./useTimetableEdit";

const EMPTY_HOURS = [9, 10, 11, 12, 1, 2, 3, 4, 5];
const EMPTY_DAYS = ["월", "화", "수", "목", "금"];

/**
 * 5a 내 시간표 · 5a-1 빈 시간표. 강의 찾기(5e)는 휴대폰에서 이 화면 위에 시트로 올라온다.
 * 데스크톱(8e-1, 8e-2, 8e)에서는 시간표가 흰 카드에 들어가고, 강의 찾기가 그 오른쪽 칸으로 열린다.
 */
export function TimetableScreen() {
  const studentId = useRequireStudent();
  const desktop = useIsDesktop();
  // null이면 서버가 고른 학기(지금 학기, 강의가 아직 없으면 가장 최근 학기)
  const [term, setTerm] = useState<string | null>(null);
  const viewKey = queryKeys.timetableView(term);
  const { data, error } = useQuery({
    queryKey: viewKey,
    queryFn: () => timetableApi.view(term),
    enabled: Boolean(studentId),
    placeholderData: keepPreviousData,
  });
  const [finding, setFinding] = useState(false);
  // 휴대폰에서 강의 찾기 시트의 높이. 시간표가 그 위의 남은 자리에 맞춰진다
  const [sheetH, setSheetH] = useState(440);
  const [previews, setPreviews] = useState<Block[]>([]);
  const [picking, setPicking] = useState<TimetableSection | null>(null);
  // 칸의 X를 눌러 빼려는 분반. 확인 창에서 한 번 묻는다
  const [removing, setRemoving] = useState<TimetableSection | null>(null);

  const client = useQueryClient();
  const edit = useTimetableEdit(viewKey, data?.term ?? "");
  const bring = useMutation({
    mutationFn: timetableApi.importRoadmap,
    onSuccess: (result) => {
      client.setQueryData<TimetableView>(viewKey, result);
      client.invalidateQueries({ queryKey: ["timetable", "lectures"] });
      toast(
        result.added > 0
          ? `${result.added}과목을 불러왔어요`
          : result.missed.length > 0
            ? "이번 학기에 열린 분반을 찾지 못했어요"
            : "로드맵에 담아 둔 과목이 없어요",
      );
    },
    onError: (e) => toast(errorMessage(e)),
  });

  if (error && !data) {
    return (
      <div className="px-5 pt-6">
        <LoadError error={error} />
      </div>
    );
  }
  if (!data) return <Spinner />;

  // 휴대폰에서 시트를 열면 시간표가 시트 위에 다 보이도록 줄어든다
  const under = finding && !desktop;
  const timed = data.sections.filter((section) => section.times.length > 0);
  const untimed = data.sections.filter((section) => section.times.length === 0);
  const codes = data.sections.map((section) => section.code);
  const blocks: Block[] = timed.flatMap((section) =>
    section.times.map((time) => ({
      key: `${section.id}-${time.day}-${time.start}`,
      name: `${section.name} ${section.section}`,
      sub: section.closed ? "폐강" : time.place,
      prof: section.professor,
      day: time.day,
      start: time.start,
      end: time.end,
      tone: codes.indexOf(section.code),
      onClick: under ? undefined : () => pick(section),
      // 빼는 단추는 데스크톱에만 둔다. 휴대폰에서는 칸을 눌러 여는 분반 창에서 뺀다
      onRemove: desktop ? () => setRemoving(section) : undefined,
    })),
  );
  // 분반 목록을 먼저 받아 두고 시트를 연다. 뜬 뒤에 받으면 올라오는 도중에 높이가 바뀐다. 못 받아도 시트는 연다
  const pick = (section: TimetableSection) => {
    client
      .ensureQueryData(pickQuery(data.term, section.code))
      .catch(() => null)
      .then(() => setPicking(section));
  };
  const empty = data.sections.length === 0 && !finding;
  const recommendHref = `/timetable/recommend?term=${data.term}`;
  const open = () => {
    if (!desktop) {
      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      window.scrollTo({ top: 0, behavior: still ? "auto" : "smooth" });
      setSheetH(half());
    }
    setFinding(true);
  };
  const close = () => {
    setFinding(false);
    setPreviews([]);
  };
  // 시트가 가장 크게 올라와도 화면은 절반 높이만큼만 비워 둔다 (어차피 시트가 덮는다)
  const pad = Math.min(sheetH, 440);
  // 데스크톱에서는 표 아래에 단추 줄이 있을 때 그만큼 덜 쓴다
  const fit = desktop
    ? `calc(100dvh - ${finding ? 206 : 272}px)`
    : under
      ? `calc(100dvh - ${pad + 104}px)`
      : undefined;

  return (
    <div
      data-wide
      style={{ paddingBottom: under ? pad : undefined }}
      className="flex flex-1 flex-col bg-white transition-[padding] duration-300 ease-out motion-reduce:transition-none lg:gap-[18px] lg:bg-transparent lg:px-7 lg:pt-6 lg:pb-7"
    >
      <div className="flex flex-col gap-1 px-5 pt-2 lg:min-h-10 lg:flex-row lg:items-center lg:gap-4 lg:p-0">
        <TermPicker view={data} onPick={setTerm} />
        {/* 데스크톱에서는 학기가 제목 자리에 온다 (시안 8e-1) */}
        <h1 className="text-2xl font-extrabold tracking-[-0.03em] lg:sr-only">시간표</h1>
      </div>
      {empty && !desktop ? (
        <motion.div
          key="empty"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.2 }}
          className="border-surface-2 mx-4 mt-3 flex flex-col overflow-hidden rounded-2xl border"
        >
          <div
            aria-hidden="true"
            className="border-surface-2 text-muted grid h-8 grid-cols-[28px_repeat(5,minmax(0,1fr))] border-b text-xs font-bold"
          >
            <span />
            {EMPTY_DAYS.map((day) => (
              <span key={day} className="flex items-center justify-center">
                {day}
              </span>
            ))}
          </div>
          <div className="relative grid h-[432px] grid-cols-[28px_minmax(0,1fr)]">
            <div aria-hidden="true" className="text-hint flex flex-col text-[11px]">
              {EMPTY_HOURS.map((hour) => (
                <span key={hour} className="h-12 pt-[3px] pl-1.5">
                  {hour}
                </span>
              ))}
            </div>
            <div
              aria-hidden="true"
              className="[background-image:linear-gradient(var(--color-surface-2)_1px,transparent_1px),linear-gradient(90deg,var(--color-surface-2)_1px,transparent_1px)] [background-size:100%_48px,20%_100%]"
            />
            <div className="absolute inset-y-0 right-0 left-7 flex flex-col items-center justify-center px-6">
              <Invite
                busy={bring.isPending}
                onBring={() => bring.mutate(data.term)}
                onFind={open}
              />
            </div>
          </div>
        </motion.div>
      ) : (
        <div className="lg:flex lg:items-stretch lg:gap-4 lg:overflow-x-clip">
          <motion.div
            key="grid"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.2 }}
            className={cn(
              "relative mx-4 transition-[margin,width,max-width] duration-300 ease-out motion-reduce:transition-none lg:m-0 lg:flex-none lg:rounded-[20px] lg:bg-white lg:py-4 lg:pr-4 lg:pl-2",
              // 옆 칸이 열리면 시간표가 왼쪽으로 줄어든다
              finding ? "mt-2.5 lg:w-[52%] lg:max-w-[560px]" : "mt-3.5 lg:w-full lg:max-w-full",
            )}
          >
            <WeekGrid
              blocks={blocks}
              previews={previews}
              rowH={desktop ? 73 : 56}
              fit={fit}
              compact={under && sheetH > LOW}
            />
            <AnimatePresence initial={false}>
              {!under &&
                untimed.map((section) => {
                  const tone = toneClass(codes.indexOf(section.code));
                  return (
                    <motion.div
                      key={section.id}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, transition: { duration: 0.1 } }}
                      transition={{ duration: 0.2, ease: "easeOut" }}
                      className={cn(
                        "group/row mt-2.5 flex min-h-11 w-full items-center rounded-xl lg:ml-2 lg:w-[calc(100%-8px)]",
                        tone,
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => pick(section)}
                        className="flex min-h-11 min-w-0 flex-1 items-center gap-2 px-3 text-left transition-opacity duration-150 active:opacity-60 lg:gap-2.5 lg:px-4"
                      >
                        <span className="flex-none rounded-md bg-white/70 px-[7px] py-[3px] text-[11.5px] font-bold">
                          {noTimeLabel(section.method)}
                        </span>
                        <span className="min-w-0 flex-1 text-[13.5px] font-bold break-keep lg:text-sm">
                          {section.name} {section.section}
                        </span>
                      </button>
                      {/* 데스크톱에서는 시간표의 칸처럼 마우스를 올리면 빼는 단추가 나온다 */}
                      <button
                        type="button"
                        aria-label={`${section.name} ${section.section} 빼기`}
                        onClick={() => setRemoving(section)}
                        className="mr-2.5 hidden size-[22px] flex-none items-center justify-center opacity-0 transition-opacity duration-150 group-hover/row:opacity-60 hover:opacity-100! focus-visible:opacity-100 lg:[@media(hover:hover)]:flex"
                      >
                        <CloseIcon size={13} />
                      </button>
                    </motion.div>
                  );
                })}
            </AnimatePresence>
            <AnimatePresence>
              {empty && (
                <motion.div
                  key="invite"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, transition: { duration: 0.12 } }}
                  transition={{ duration: 0.25, ease: "easeOut" }}
                  className="pointer-events-none absolute inset-0 flex items-center justify-center"
                >
                  <div className="pointer-events-auto rounded-[20px] bg-white px-10 pt-8 pb-7 shadow-[0_12px_32px_rgba(3,46,110,0.12),0_0_0_1px_var(--color-surface-2)]">
                    <Invite
                      busy={bring.isPending}
                      onBring={() => bring.mutate(data.term)}
                      onFind={open}
                    />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
          <AnimatePresence>
            {finding && desktop && (
              <motion.div
                key="panel"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20, transition: { duration: 0.15, ease: "easeOut" } }}
                transition={{ duration: 0.3, ease: "easeOut" }}
                className="relative min-h-[520px] min-w-0 flex-1"
              >
                {/* 높이는 왼쪽 시간표 카드를 따르고, 열리는 동안 내용이 찌그러지지 않게 최소 너비를 둔다 */}
                <section
                  aria-label="강의 찾기"
                  className="absolute inset-y-0 left-0 flex w-full min-w-[340px] flex-col overflow-hidden rounded-[20px] bg-white px-1 pt-[22px]"
                >
                  <FindPanel
                    titled
                    term={data.term}
                    viewKey={viewKey}
                    onPreview={setPreviews}
                    onClose={close}
                  />
                </section>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
      {!finding && !desktop && (
        <BottomBar>
          <Link
            href={recommendHref}
            className="press bg-surface flex h-14 flex-1 items-center justify-center rounded-2xl text-base font-bold"
          >
            시간표 추천
          </Link>
          {!empty && (
            <Button onClick={open} className="flex-1">
              강의 찾기
            </Button>
          )}
        </BottomBar>
      )}
      {/* 데스크톱에서도 단추는 시간표 아래에 둔다 (2026-12-18) */}
      <AnimatePresence initial={false}>
        {!finding && desktop && (
          <motion.div
            key="actions"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 48 }}
            exit={{ opacity: 0, height: 0, marginTop: -18, transition: { duration: 0.15 } }}
            transition={{ duration: 0.25, ease: "easeOut" }}
            className="flex flex-none justify-end gap-2 overflow-hidden"
          >
            <button
              type="button"
              onClick={open}
              className="press h-12 flex-none rounded-[14px] bg-white px-7 text-[15px] font-bold"
            >
              강의 찾기
            </button>
            <Link
              href={recommendHref}
              className="press bg-primary flex h-12 flex-none items-center rounded-[14px] px-7 text-[15px] font-bold text-white"
            >
              시간표 추천
            </Link>
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {under && (
          <FindSheet
            key="find"
            term={data.term}
            viewKey={viewKey}
            height={sheetH}
            onHeight={setSheetH}
            onPreview={setPreviews}
            onClose={close}
          />
        )}
        {removing && (
          <RemoveDialog
            key="remove"
            name={removing.name}
            pending={edit.busy}
            onConfirm={() =>
              edit.remove.mutate(removing.id, {
                onSuccess: () => {
                  setRemoving(null);
                  toast(`${withEul(removing.name)} 뺐어요`);
                },
              })
            }
            onClose={() => setRemoving(null)}
          />
        )}
        {picking && (
          <PickSheet
            key={`pick-${picking.id}`}
            term={data.term}
            viewKey={viewKey}
            section={picking}
            onClose={() => setPicking(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

/** 빈 시간표의 안내와 버튼 (시안 5a-1, 8e-2). */
function Invite({
  busy,
  onBring,
  onFind,
}: {
  busy: boolean;
  onBring: () => void;
  onFind: () => void;
}) {
  return (
    <div className="flex flex-col items-center gap-1.5 text-center lg:gap-2">
      <p className="text-[17px] font-extrabold tracking-[-0.02em] lg:text-[19px]">
        이번 학기 강의를 담아보세요
      </p>
      <p className="text-muted text-[13.5px] leading-normal lg:text-[14.5px]">
        로드맵에 담아 둔 과목을 불러오면
        <br />
        시간표가 바로 채워져요
      </p>
      <div className="mt-2.5 flex gap-2 lg:mt-3.5">
        <button
          type="button"
          disabled={busy}
          onClick={onBring}
          className="press bg-primary flex h-11 items-center rounded-xl px-4 text-[14.5px] font-bold whitespace-nowrap text-white disabled:opacity-60 lg:h-12 lg:rounded-[14px] lg:px-5 lg:text-[15px]"
        >
          로드맵에서 불러오기
        </button>
        <button
          type="button"
          onClick={onFind}
          className="press border-primary-line text-primary-strong lg:bg-surface lg:text-ink flex h-11 items-center rounded-xl border bg-white px-4 text-[14.5px] font-bold whitespace-nowrap lg:h-12 lg:rounded-[14px] lg:border-transparent lg:px-5 lg:text-[15px]"
        >
          강의 찾기
        </button>
      </div>
    </div>
  );
}

/** 보고 있는 학기. 강의시간표가 있는 학기가 여럿이면 눌러서 바꾼다. */
function TermPicker({ view, onPick }: { view: TimetableView; onPick: (term: string) => void }) {
  const [open, setOpen] = useState(false);
  const look =
    "text-muted text-sm font-semibold lg:text-ink lg:text-[26px] lg:font-extrabold lg:tracking-[-0.03em]";
  if (view.terms.length < 2) return <span className={look}>{view.label}</span>;
  return (
    <div className="relative self-start">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={cn(look, "-my-2 flex min-h-9 items-center gap-1")}
      >
        {view.label}
        <Chevron
          size={13}
          className={cn("transition-transform duration-200 lg:size-[18px]", open && "rotate-180")}
        />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div key="menu" exit={{ opacity: 0, transition: { duration: 0.1 } }}>
            <button
              type="button"
              tabIndex={-1}
              aria-hidden="true"
              onClick={() => setOpen(false)}
              className="fixed inset-0 z-10 cursor-default"
            />
            <motion.div
              role="menu"
              initial={{ opacity: 0, scale: 0.96, y: -4 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ duration: 0.15, ease: "easeOut" }}
              className="border-line absolute top-8 left-0 z-20 flex w-40 origin-top-left flex-col rounded-[14px] border bg-white p-1.5 shadow-[0_12px_32px_rgba(3,46,110,0.12)] lg:top-11"
            >
              {view.terms.map((option) => (
                <button
                  key={option.term}
                  type="button"
                  role="menuitemradio"
                  aria-checked={option.term === view.term}
                  onClick={() => {
                    setOpen(false);
                    onPick(option.term);
                  }}
                  className={cn(
                    "flex min-h-11 items-center rounded-[10px] px-3 text-left text-[14.5px]",
                    option.term === view.term ? "text-primary-strong font-bold" : "font-semibold",
                  )}
                >
                  {option.label}
                </button>
              ))}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
