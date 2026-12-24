"use client";

import { useMutation } from "@tanstack/react-query";
import { AnimatePresence } from "motion/react";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { CloseIcon } from "@/components/ui/icons";
import { errorMessage } from "@/lib/api";
import type { CertItem, CertKind, Certification } from "@/types/admin";
import { cn } from "@/utils/cn";
import { adminApi } from "../api";
import { GripIcon } from "../components/icons";
import { Ask, Modal, ModalButtons } from "../components/Modal";
import { TextButton } from "../components/parts";
import { Picker } from "../components/Picker";
import { useDragLists, type Spot } from "../components/useDragLists";
import { useLeave, useUnsaved } from "../components/useUnsaved";
import { StepNumber } from "./StepNumber";

const KINDS: { value: CertKind | null; label: string }[] = [
  { value: "certificate", label: "자격증" },
  { value: "contest", label: "공모전" },
  { value: "capstone", label: "캡스톤디자인" },
  { value: "thesis", label: "논문" },
  { value: null, label: "기타" },
];
const MOST = 12;

/** 고를 수 있는 시작 학번: 내년 입학생부터 10년 */
function cohortChoices(now: number | null) {
  const newest = new Date().getFullYear() + 1;
  const years = Array.from({ length: 10 }, (_, i) => newest - i);
  if (now !== null && !years.includes(now)) years.push(now);
  return [
    { value: null as number | null, label: "모든 학번" },
    ...years.map((y) => ({ value: y as number | null, label: `${y % 100}학번부터` })),
  ];
}

type Side = "required" | "optional";
/** 줄마다 붙이는 번호. 이름을 고치거나 자리를 옮겨도 같은 줄로 알아보게 한다 */
type Row = CertItem & { id: string };
type Rows = Record<Side, Row[]>;
const SIDES: { side: Side; title: string; more: string }[] = [
  { side: "required", title: "꼭 할 항목", more: "+ 요건 추가" },
  { side: "optional", title: "고를 항목", more: "+ 고를 항목 추가" },
];

const sideOf = (rows: Rows, id: string): Side =>
  rows.required.some((row) => row.id === id) ? "required" : "optional";

function moved(rows: Rows, id: string, to: Spot): Rows {
  const row = rows[sideOf(rows, id)].find((r) => r.id === id);
  if (!row) return rows;
  const next: Rows = {
    required: rows.required.filter((r) => r.id !== id),
    optional: rows.optional.filter((r) => r.id !== id),
  };
  next[to.list as Side].splice(to.index, 0, row);
  return next;
}

/** 졸업 인증 수정 (시안 A1-4). 임시로 저장되고, 적용하기를 눌러야 학생에게 쓰인다. */
export function CertDialog({
  unitId,
  version,
  title,
  start,
  hasDraft,
  onDone,
  onClose,
}: {
  unitId: string;
  /** 이 창을 열었을 때의 version */
  version: number;
  title: string;
  start: Certification;
  hasDraft: boolean;
  onDone: (message: string) => Promise<void>;
  onClose: () => void;
}) {
  const [first] = useState<Rows>(() => ({
    required: start.required.map((item, i) => ({ ...item, id: `r${i}` })),
    optional: start.optional.map((item, i) => ({ ...item, id: `o${i}` })),
  }));
  const [rows, setRows] = useState(first);
  const [nextId, setNextId] = useState(0);
  const [min, setMin] = useState(start.min ?? 1);
  const [checked, setChecked] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const [from] = useState(version);
  const dirty = min !== (start.min ?? 1) || JSON.stringify(rows) !== JSON.stringify(first);
  const leave = useLeave();
  const leaving = useUnsaved(dirty, onClose);
  const close = () => leave(onClose);
  const { drag, start: grab } = useDragLists((id, to) => setRows((now) => moved(now, id, to)));

  // 고를 항목을 빼서 채울 수 있는 것보다 많아지면 줄인다
  const need = Math.min(Math.max(min, 1), Math.max(rows.optional.length, 1));
  const names = [...rows.required, ...rows.optional].map((row) => row.text.trim());
  const wrong = (row: Row) =>
    !row.text.trim() || names.filter((name) => name === row.text.trim()).length > 1;
  const save = useMutation({
    mutationFn: () => {
      const clean = (side: Side) =>
        rows[side].map(({ text, detail, kind, cohort_from }) => ({
          text: text.trim(),
          detail: detail.trim(),
          kind,
          cohort_from,
        }));
      return adminApi.saveCertification(unitId, from, {
        required: clean("required"),
        optional: clean("optional"),
        min: rows.optional.length > 0 ? need : 0,
      });
    },
    onSuccess: () => onDone("임시 저장했어요"),
  });
  const discard = useMutation({
    mutationFn: () => adminApi.discardCertification(unitId, from),
    onSuccess: () => onDone("임시 저장한 기준을 삭제했어요"),
    onError: () => setDiscarding(false),
  });
  const busy = save.isPending || discard.isPending;
  const failed = save.error ?? discard.error;
  const problem =
    checked && names.length === 0
      ? "항목을 하나 이상 넣어 주세요."
      : checked && [...rows.required, ...rows.optional].some(wrong)
        ? "비어 있거나 겹치는 항목이 있어요."
        : failed
          ? errorMessage(failed)
          : null;

  const edit = (side: Side, id: string, changes: Partial<CertItem>) =>
    setRows({
      ...rows,
      [side]: rows[side].map((row) => (row.id === id ? { ...row, ...changes } : row)),
    });
  const add = (side: Side) => {
    const row: Row = { id: `n${nextId}`, text: "", detail: "", kind: null, cohort_from: null };
    setRows({ ...rows, [side]: [...rows[side], row] });
    setNextId(nextId + 1);
  };
  // 꼭 할 항목과 고를 항목 사이를 넘어가면 줄이 새로 그려져 손잡이가 초점을 잃는다
  const grips = useRef<HTMLDivElement>(null);
  const nudged = useRef<string | null>(null);
  useEffect(() => {
    if (nudged.current === null) return;
    grips.current?.querySelector<HTMLElement>(`[data-grip="${nudged.current}"]`)?.focus();
    nudged.current = null;
  }, [rows]);
  /** 손잡이에 초점을 두고 위아래 키로 옮긴다. 꼭 할 항목의 맨 아래에서 더 내리면 고를 항목으로 간다 */
  const nudge = (side: Side, index: number) => (event: KeyboardEvent) => {
    const step = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0;
    if (!step) return;
    event.preventDefault();
    const to = index + step;
    const { id } = rows[side][index];
    nudged.current = id;
    if (to >= 0 && to < rows[side].length) setRows(moved(rows, id, { list: side, index: to }));
    else if (side === "required" && step === 1) {
      setRows(moved(rows, id, { list: "optional", index: 0 }));
    } else if (side === "optional" && step === -1) {
      setRows(moved(rows, id, { list: "required", index: rows.required.length }));
    }
  };
  const submit = () => {
    setChecked(true);
    if (names.length > 0 && ![...rows.required, ...rows.optional].some(wrong)) save.mutate();
  };
  const held = drag && [...rows.required, ...rows.optional].find((row) => row.id === drag.id);

  return (
    <Modal
      title={title}
      width={760}
      onClose={close}
      aside={
        hasDraft && (
          <TextButton tone="danger" onClick={() => setDiscarding(true)} disabled={busy}>
            임시 저장 삭제
          </TextButton>
        )
      }
    >
      <div ref={grips} inert={busy} className="flex flex-col gap-[18px]">
        {SIDES.map(({ side, title: name, more }) => (
          <section
            key={side}
            aria-label={name}
            data-drop-list={side}
            className={cn(
              "flex flex-col gap-2 rounded-[14px] pr-3 pl-1.5",
              side === "optional" && "bg-surface py-3.5",
            )}
          >
            {side === "optional" && rows.optional.length > 0 && (
              <div className="flex min-h-[34px] items-center gap-2.5 pl-[30px] sm:pl-[34px]">
                {rows.required.length > 0 && <StepNumber value={rows.required.length + 1} />}
                <Stepper value={need} max={rows.optional.length} onChange={setMin} />
              </div>
            )}
            {rows[side].map((row, i) => (
              <div key={row.id} className="flex flex-col">
                <DropLine on={isHere(drag?.to, side, i, rows[side], drag?.id)} />
                <div
                  data-drag-id={row.id}
                  className={cn(
                    "flex flex-wrap items-center gap-1.5 sm:flex-nowrap sm:gap-2.5",
                    drag?.id === row.id && "opacity-35",
                  )}
                >
                  <button
                    type="button"
                    data-grip={row.id}
                    aria-label={`${row.text || "항목"} 옮기기 (위아래 화살표 키)`}
                    onPointerDown={grab(row.id)}
                    onKeyDown={nudge(side, i)}
                    className="text-muted flex h-[46px] w-6 flex-none cursor-grab touch-none items-center justify-center rounded-md"
                  >
                    <GripIcon />
                  </button>
                  {side === "required" && <StepNumber value={i + 1} />}
                  <span
                    className={cn(
                      "focus-within:border-primary flex min-h-[46px] min-w-0 flex-1 flex-wrap items-center gap-x-1.5 rounded-[10px] border bg-white px-[11px] py-1 transition-colors duration-200",
                      checked && wrong(row) ? "border-danger" : "border-line-chip",
                    )}
                  >
                    <input
                      aria-label="항목 이름"
                      aria-invalid={checked && wrong(row)}
                      placeholder="항목 이름"
                      autoFocus={row.id.startsWith("n")}
                      value={row.text}
                      maxLength={120}
                      // 적은 글자만큼만 자리를 차지해, 설명이 바로 뒤에 이어진다
                      size={Math.max(8, Math.round([...row.text].length * 1.9))}
                      onChange={(event) => edit(side, row.id, { text: event.target.value })}
                      className="placeholder:text-hint [field-sizing:content] max-w-full min-w-0 bg-transparent text-base font-bold outline-none placeholder:font-medium sm:text-[15px]"
                    />
                    {/* 긴 설명은 아래 줄로 내려가 끝까지 보인다 */}
                    <textarea
                      aria-label="설명"
                      placeholder="설명"
                      rows={1}
                      value={row.detail}
                      maxLength={160}
                      onKeyDown={(event) => event.key === "Enter" && event.preventDefault()}
                      onChange={(event) =>
                        edit(side, row.id, { detail: event.target.value.replace(/\s*\n\s*/g, " ") })
                      }
                      className="placeholder:text-hint text-muted [field-sizing:content] max-w-full min-w-[120px] flex-auto resize-none bg-transparent text-base leading-[1.45] outline-none sm:text-[13.5px]"
                    />
                  </span>
                  {/* 휴대폰에서는 종류와 학번이 아래 줄로 내려간다 */}
                  <div
                    className={cn(
                      "order-last flex basis-full gap-1.5 sm:contents",
                      side === "required" ? "pl-16" : "pl-[30px]",
                    )}
                  >
                    <Picker
                      label={`${row.text || "항목"} 종류`}
                      size="field"
                      className="min-w-0 flex-1 sm:w-[108px] sm:flex-none"
                      value={row.kind}
                      groups={[{ items: KINDS }]}
                      onChange={(kind) => edit(side, row.id, { kind })}
                    />
                    <Picker
                      label={`${row.text || "항목"} 학번`}
                      size="field"
                      className="min-w-0 flex-1 sm:w-[108px] sm:flex-none"
                      value={row.cohort_from}
                      groups={[{ items: cohortChoices(row.cohort_from) }]}
                      onChange={(cohort_from) => edit(side, row.id, { cohort_from })}
                    />
                  </div>
                  <button
                    type="button"
                    aria-label={`${row.text || "항목"} 빼기`}
                    onClick={() =>
                      setRows({ ...rows, [side]: rows[side].filter((r) => r.id !== row.id) })
                    }
                    className="text-muted press flex size-7 flex-none items-center justify-center rounded-lg"
                  >
                    <CloseIcon size={16} />
                  </button>
                </div>
              </div>
            ))}
            <DropLine on={isHere(drag?.to, side, rows[side].length, rows[side], drag?.id)} />
            {rows[side].length < MOST && (
              <TextButton
                className={cn(
                  "self-start py-1 text-sm",
                  side === "required" && rows.required.length > 0
                    ? "ml-[66px] sm:ml-[72px]"
                    : "ml-8",
                )}
                onClick={() => add(side)}
              >
                {more}
              </TextButton>
            )}
          </section>
        ))}
      </div>
      {problem && (
        <p role="alert" className="text-danger pt-4 text-sm font-semibold">
          {problem}
        </p>
      )}
      <ModalButtons confirm="임시 저장" pending={busy} onConfirm={submit} onCancel={close} />
      <AnimatePresence>
        {discarding && (
          <Ask
            key="discard"
            title={`임시 저장한 ${title}을 삭제할까요?`}
            confirm="삭제"
            tone="danger"
            pending={discard.isPending}
            onConfirm={() => discard.mutate()}
            onClose={() => setDiscarding(false)}
          />
        )}
      </AnimatePresence>
      {leaving}
      {drag && held && (
        <div
          aria-hidden="true"
          style={{ left: drag.left, top: drag.top, width: drag.width }}
          className="border-primary pointer-events-none fixed z-50 flex min-h-[46px] rotate-[-1deg] items-center gap-2 rounded-[10px] border-[1.5px] bg-white px-3.5 shadow-[0_16px_36px_rgba(3,46,110,0.26)]"
        >
          <span className="truncate text-[15px] font-bold">{held.text || "항목"}</span>
          <span className="text-muted truncate text-[13.5px]">{held.detail}</span>
        </div>
      )}
    </Modal>
  );
}

/** 끌고 있는 것이 이 줄 위에 놓일지. 번호는 끌고 있는 것을 뺀 목록에서 센 것이라 맞춰 본다. */
function isHere(
  to: Spot | null | undefined,
  list: Side,
  index: number,
  rows: Row[],
  held: string | undefined,
): boolean {
  if (!to || to.list !== list || rows[index]?.id === held) return false;
  return rows.slice(0, index).filter((row) => row.id !== held).length === to.index;
}

/** 놓일 자리에 긋는 파란 줄. 자리를 차지하지 않아 줄들이 밀리지 않는다. */
function DropLine({ on }: { on: boolean }) {
  return (
    <span aria-hidden="true" className="relative block h-0">
      {on && <span className="bg-primary absolute -top-[5.5px] right-9 left-8 h-[3px] rounded" />}
    </span>
  );
}

/** 고를 항목에서 몇 개를 채워야 하는지. */
function Stepper({
  value,
  max,
  onChange,
}: {
  value: number;
  max: number;
  onChange: (value: number) => void;
}) {
  const shape =
    "border-line-chip press flex size-[34px] items-center justify-center rounded-[9px] border bg-white text-lg font-semibold disabled:text-icon";
  return (
    <span className="flex items-center gap-1">
      <button
        type="button"
        aria-label="줄이기"
        disabled={value <= 1}
        onClick={() => onChange(value - 1)}
        className={shape}
      >
        −
      </button>
      <span
        aria-live="polite"
        className="min-w-[78px] text-center text-[15px] font-extrabold tabular-nums"
      >
        {value}개 이상
      </span>
      <button
        type="button"
        aria-label="늘리기"
        disabled={value >= max}
        onClick={() => onChange(value + 1)}
        className={shape}
      >
        +
      </button>
    </span>
  );
}
