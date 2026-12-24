"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "motion/react";
import Image from "next/image";
import { useEffect, useId, useRef, useState } from "react";
import { Chevron, Spinner } from "@/components/ui";
import { LoadError } from "@/components/ui/LoadError";
import { AnimatePresence } from "@/components/ui/motion";
import { errorMessage } from "@/lib/api";
import { queryKeys } from "@/lib/queryKeys";
import { toast } from "@/stores/toastStore";
import type { ReportDetail, ReportKind } from "@/types/admin";
import { cn } from "@/utils/cn";
import { dateTimeLabel } from "@/utils/date";
import { shortUnitName } from "@/utils/korean";
import { adminApi } from "../api";
import { Modal, ModalButtons, RadioRows } from "../components/Modal";
import { Panel } from "../components/parts";
import { kindName, ReasonChip, REASONS } from "./parts";
import { PhotoViewer } from "./PhotoViewer";

/** 처리하면 같은 자리에 다음 신고가 뜬다. 두 번 누른 것이 그 신고까지 처리하지 않게, 뜬 뒤 이만큼(ms)은 누름을 받지 않는다 */
const SETTLE = 500;

/** 신고된 글 하나와 처리 단추 (시안 A4, A4-1, A4-2). */
export function ReportPanel({
  kind,
  id,
  topReason,
  onDone,
}: {
  kind: ReportKind;
  id: number;
  /** 가장 많은 신고 이유. 지울 때 처음에 골라 둔다 */
  topReason: string;
  onDone: () => Promise<void>;
}) {
  const client = useQueryClient();
  const [removing, setRemoving] = useState(false);
  const detail = useQuery({
    queryKey: queryKeys.adminReport(kind, id),
    queryFn: () => adminApi.report(kind, id),
  });
  const refresh = async () => {
    await client.invalidateQueries({ queryKey: queryKeys.adminReports });
    void client.invalidateQueries({ queryKey: queryKeys.adminMe });
  };
  const undo = useMutation({
    mutationFn: () => adminApi.undoReport(kind, id),
    onSuccess: async () => {
      await refresh();
      toast("되돌렸어요");
    },
    onError: (error) => toast(errorMessage(error)),
  });
  const resolve = useMutation({
    /** 지우면 그 이유를, 그대로 두면 null을 준다 */
    mutationFn: (reason: string | null) => adminApi.resolveReport(kind, id, reason),
    onSuccess: async (_, reason) => {
      setRemoving(false);
      toast(reason === null ? "이상 없음으로 처리했어요" : "삭제했어요", {
        label: "되돌리기",
        onClick: () => undo.mutate(),
      });
      await onDone();
    },
    onError: (error) => {
      setRemoving(false);
      toast(errorMessage(error));
      void refresh();
    },
  });
  const report = detail.data;
  const ready = report !== undefined;
  const shownAt = useRef(0);
  useEffect(() => {
    if (ready) shownAt.current = performance.now();
  }, [ready]);
  /** 다음 신고가 막 뜬 때의 누름은 앞의 신고에 한 것이다 */
  const press = (act: () => void) => () => {
    if (performance.now() - shownAt.current > SETTLE) act();
  };

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-4">
      <Panel className="flex min-h-[240px] flex-1 flex-col overflow-y-auto px-[26px] py-6">
        {detail.isError && <LoadError error={detail.error} />}
        {detail.isPending && <Spinner />}
        {report && <Content report={report} />}
      </Panel>
      <Panel className="flex min-h-20 flex-none flex-wrap items-center justify-between gap-x-6 gap-y-3 py-4 pr-[18px] pl-[26px]">
        <dl className="flex flex-wrap gap-x-[22px] gap-y-1 text-[14.5px]">
          <div className="flex gap-2">
            <dt className="text-muted">글쓴이</dt>
            <dd className="font-bold">{report ? (report.nickname ?? "익명") : ""}</dd>
          </div>
          {report && report.removed !== null && (
            <div className="flex gap-2">
              <dt className="text-muted">전에 삭제한 글</dt>
              <dd className={cn("font-bold", report.removed > 0 && "text-danger")}>
                {report.removed > 0 ? `${report.removed}개` : "없음"}
              </dd>
            </div>
          )}
        </dl>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={press(() => resolve.mutate(null))}
            disabled={!report || resolve.isPending}
            className={cn(
              "bg-surface press h-12 rounded-xl px-[22px] text-[15px] font-bold",
              resolve.isPending && "opacity-60",
            )}
          >
            이상 없음
          </button>
          <button
            type="button"
            onClick={press(() => setRemoving(true))}
            disabled={!report || resolve.isPending}
            className={cn(
              "bg-danger press h-12 rounded-xl px-[26px] text-[15px] font-bold text-white",
              resolve.isPending && "opacity-60",
            )}
          >
            삭제
          </button>
        </div>
      </Panel>
      <AnimatePresence>
        {removing && (
          <RemoveDialog
            key="remove"
            kind={kind}
            topReason={topReason}
            pending={resolve.isPending}
            onRemove={(reason) => resolve.mutate(reason)}
            onClose={() => setRemoving(false)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

function Content({ report }: { report: ReportDetail }) {
  const [opened, setOpened] = useState<number | null>(null);
  return (
    <>
      <span className="flex flex-wrap items-center gap-2">
        <span className="bg-primary-soft text-primary-strong rounded-lg px-2.5 py-[5px] text-[12.5px] font-bold">
          {shortUnitName(report.track)}
        </span>
        <span className="text-muted text-[13.5px] font-medium tabular-nums">
          {dateTimeLabel(report.created_at)}
        </span>
      </span>
      {report.title === null ? (
        <p className="pt-3.5 text-[19px] leading-[1.6] font-bold tracking-[-0.02em] break-words whitespace-pre-wrap">
          {report.body}
        </p>
      ) : (
        <>
          <h2 className="pt-3.5 pb-2.5 text-[23px] leading-[1.3] font-extrabold tracking-[-0.035em] break-words">
            {report.title}
          </h2>
          <p className="text-[15.5px] leading-[1.75] font-medium break-words whitespace-pre-wrap">
            {report.body}
          </p>
        </>
      )}
      {report.photos.length > 0 && (
        <div className="flex flex-wrap gap-2.5 pt-4">
          {report.photos.map((photo, i) => (
            <button
              key={photo.url}
              type="button"
              onClick={() => setOpened(i)}
              aria-label={`사진 ${i + 1} 크게 보기`}
              className="bg-surface press relative h-[124px] w-[140px] overflow-hidden rounded-xl"
            >
              <Image
                src={photo.url}
                alt=""
                fill
                unoptimized
                className="rounded-xl object-cover outline outline-1 -outline-offset-1 outline-black/10"
              />
            </button>
          ))}
        </div>
      )}
      <div className="flex flex-col gap-2 pt-4 empty:hidden">
        {report.post && (
          <FoldedText label="댓글이 달린 글" title={report.post.title} body={report.post.body} />
        )}
        {report.before !== null && (
          <FoldedText label="신고 당시 내용" title="" body={report.before} />
        )}
      </div>
      <h3 className="flex items-baseline gap-2 pt-5 pb-2.5 text-[15.5px] font-extrabold">
        신고한 이유
        <span className="text-danger text-sm tabular-nums">{report.count}명</span>
      </h3>
      <ul>
        {report.reasons.map((row) => (
          <li
            key={row.reason}
            className="border-surface-2 grid min-h-[50px] grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 border-t py-2.5"
          >
            <ReasonChip reason={row.reason} />
            <span className="flex flex-col gap-1 text-sm leading-normal font-medium break-words">
              {row.details.map((detail, i) => (
                <span key={`${i} ${detail}`}>“{detail}”</span>
              ))}
            </span>
            <span className="text-[14.5px] font-extrabold tabular-nums">{row.count}명</span>
          </li>
        ))}
      </ul>
      <AnimatePresence>
        {opened !== null && (
          <PhotoViewer photos={report.photos} start={opened} onClose={() => setOpened(null)} />
        )}
      </AnimatePresence>
    </>
  );
}

/** 누르면 내용이 펼쳐지는 회색 상자. */
function FoldedText({ label, title, body }: { label: string; title: string; body: string }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className="bg-surface rounded-xl">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
        className="flex min-h-[54px] w-full items-center gap-3 px-3.5 text-left"
      >
        <span className="text-muted flex-none text-[13.5px]">{label}</span>
        <span className="min-w-0 flex-1 truncate text-[15px] font-bold">{title}</span>
        <Chevron
          className={cn("text-muted flex-none transition-transform", open && "rotate-180")}
        />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            id={id}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="overflow-hidden"
          >
            <p className="px-3.5 pb-3.5 text-sm leading-[1.7] break-words whitespace-pre-wrap">
              {body}
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** 지우는 이유를 고르는 창 (시안 A5). */
function RemoveDialog({
  kind,
  topReason,
  pending,
  onRemove,
  onClose,
}: {
  kind: ReportKind;
  topReason: string;
  pending: boolean;
  onRemove: (reason: string) => void;
  onClose: () => void;
}) {
  const name = useId();
  const [reason, setReason] = useState(topReason);
  return (
    <Modal title={`이 ${kindName(kind)}을 삭제할까요?`} width={440} onClose={onClose}>
      <RadioRows
        label="삭제 이유"
        name={name}
        value={reason}
        options={REASONS.map((r) => ({ value: r, label: r }))}
        onChange={setReason}
      />
      <ModalButtons
        confirm="삭제"
        tone="danger"
        pending={pending}
        onConfirm={() => onRemove(reason)}
        onCancel={onClose}
      />
    </Modal>
  );
}
