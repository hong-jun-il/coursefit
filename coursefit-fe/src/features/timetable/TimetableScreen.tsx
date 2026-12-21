"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "motion/react";
import { useState } from "react";
import { Spinner } from "@/components/ui";
import { LoadError } from "@/components/ui/LoadError";
import { AnimatePresence } from "@/components/ui/motion";
import { useIsDesktop } from "@/hooks/useIsDesktop";
import { useRequireStudent } from "@/hooks/useRequireStudent";
import { errorMessage } from "@/lib/api";
import { queryKeys } from "@/lib/queryKeys";
import { toast } from "@/stores/toastStore";
import type { TimetableSection, TimetableView } from "@/types/timetable";
import { cn } from "@/utils/cn";
import { withEul } from "@/utils/korean";
import { timetableApi } from "./api";
import { EmptyTimetable, Invite } from "./components/EmptyTimetable";
import { FindPanel } from "./components/FindPanel";
import { FindSheet, LOW } from "./components/FindSheet";
import { PickSheet, pickQuery } from "./components/PickSheet";
import { RemoveDialog } from "./components/RemoveDialog";
import { TermPicker } from "./components/TermPicker";
import { ACTIONS_GAP, ACTIONS_HEIGHT, TimetableActions } from "./components/TimetableActions";
import { UntimedRow } from "./components/UntimedRow";
import { sectionBlocks, WeekGrid } from "./components/WeekGrid";
import { useFinding } from "./useFinding";
import { useTimetableEdit } from "./useTimetableEdit";

/**
 * 표 바깥에 있는 것들의 높이(px). 표를 화면 높이에 맞출 때 화면 높이에서 뺀다.
 * 화면의 여백, 학기 줄, 카드의 여백, 요일 줄을 바꾸면 여기도 함께 고친다.
 */
const OUTSIDE = {
  /** 데스크톱: 위아래 여백, 학기 줄, 카드의 여백, 요일 줄 */
  desktop: 206,
  /** 데스크톱에서 표 아래의 단추 줄과 그 위의 틈 */
  actions: ACTIONS_HEIGHT + ACTIONS_GAP,
  /** 휴대폰에서 강의 찾기 시트를 열었을 때: 학기와 제목, 요일 줄 */
  sheet: 104,
};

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
  const { finding, under, sheetH, setSheetH, previews, setPreviews, open, close } =
    useFinding(desktop);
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

  // 빼는 단추는 데스크톱에만 둔다. 휴대폰에서는 칸을 눌러 여는 분반 창에서 뺀다
  const blocks = sectionBlocks(data.sections, (section) => ({
    // 폐강된 분반은 강의실 자리에 그것을 알린다
    ...(section.closed && { sub: "폐강" }),
    onClick: under ? undefined : () => pick(section),
    onRemove: desktop ? () => setRemoving(section) : undefined,
  }));
  const untimed = data.sections.filter((section) => section.times.length === 0);
  // 분반 목록을 먼저 받아 두고 시트를 연다. 뜬 뒤에 받으면 올라오는 도중에 높이가 바뀐다. 못 받아도 시트는 연다
  const pick = (section: TimetableSection) => {
    client
      .ensureQueryData(pickQuery(data.term, section.code))
      .catch(() => null)
      .then(() => setPicking(section));
  };
  const empty = data.sections.length === 0 && !finding;
  // 시트가 가장 크게 올라와도 화면은 절반 높이만큼만 비워 둔다 (어차피 시트가 덮는다)
  const pad = Math.min(sheetH, 440);
  // 표가 화면 높이에 맞게 줄어들도록, 화면 높이에서 표 바깥의 높이를 뺀다
  const fit = desktop
    ? `calc(100dvh - ${OUTSIDE.desktop + (finding ? 0 : OUTSIDE.actions)}px)`
    : under
      ? `calc(100dvh - ${pad + OUTSIDE.sheet}px)`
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
        <EmptyTimetable
          busy={bring.isPending}
          onBring={() => bring.mutate(data.term)}
          onFind={open}
        />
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
                untimed.map((section) => (
                  <motion.div
                    key={section.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, transition: { duration: 0.1 } }}
                    transition={{ duration: 0.2, ease: "easeOut" }}
                  >
                    <UntimedRow
                      section={section}
                      tone={data.sections.indexOf(section)}
                      onClick={() => pick(section)}
                      onRemove={() => setRemoving(section)}
                    />
                  </motion.div>
                ))}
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
      <TimetableActions
        desktop={desktop}
        finding={finding}
        empty={empty}
        recommendHref={`/timetable/recommend?term=${data.term}`}
        onFind={open}
      />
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
