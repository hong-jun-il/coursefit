"use client";

import { motion } from "motion/react";
import { useEffect, useId, useState, type KeyboardEvent, type ReactNode } from "react";
import { CloseIcon } from "@/components/ui/icons";
import { useSheet } from "@/hooks/useSheet";
import { cn } from "@/utils/cn";
import { pickedRow } from "./parts";

/** 창이 겹쳐 있을 때 Esc로 맨 위의 것만 닫는다. */
const closeOnEsc = (onClose: () => void) => (event: KeyboardEvent) => {
  if (event.key !== "Escape") return;
  event.stopPropagation();
  onClose();
};

/** 창마다, 그 창을 연 단추 */
const openers = new WeakMap<Element, Element>();

/**
 * useSheet는 닫힐 때 연 단추로 초점을 되돌린다. 창에서 다른 창으로 이어질 때는(초대 → 링크) 연 단추가
 * 앞 창과 함께 사라지고 없어서, 앞 창을 연 단추까지 거슬러 올라간다.
 */
function useDialog(onClose: () => void) {
  const [opener] = useState<Element | null>(() => {
    const active = document.activeElement;
    if (active && active !== document.body) return active;
    // 누른 단추가 요청하는 동안 꺼져서 초점을 잃었다. 앞 창을 연 단추를 물려받는다
    const before = [...document.querySelectorAll("[role=dialog]")].at(-1);
    return (before && openers.get(before)) ?? null;
  });
  const dialog = useSheet(onClose);
  useEffect(() => {
    if (dialog.current && opener) openers.set(dialog.current, opener);
    return () =>
      queueMicrotask(() => {
        if (document.activeElement && document.activeElement !== document.body) return;
        let to: Element | null | undefined = opener;
        while (to && !to.isConnected) {
          const closed: Element | null = to.closest("[role=dialog]");
          to = closed && openers.get(closed);
        }
        if (to instanceof HTMLElement) to.focus({ preventScroll: true });
      });
  }, [dialog, opener]);
  return dialog;
}

function Backdrop({ onClose }: { onClose: () => void }) {
  return (
    <motion.button
      type="button"
      aria-label="닫기"
      tabIndex={-1}
      onClick={onClose}
      className="bg-ink/45 fixed inset-0 cursor-default"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.15, ease: "easeOut" } }}
      transition={{ duration: 0.2 }}
    />
  );
}

/**
 * 가운데에 뜨는 창. AnimatePresence 안에 두면 닫힐 때도 사라지는 움직임이 있다.
 * 창 안의 고르는 목록이 창 밖으로 나올 수 있게, 넘치는 내용은 창이 아니라 바깥이 스크롤된다.
 * 처음에 초점을 둘 칸에는 data-autofocus를 단다.
 */
export function Modal({
  title,
  sub,
  aside,
  width = 460,
  onClose,
  children,
}: {
  title: string;
  /** 제목 아래의 작은 글 (예: 이메일) */
  sub?: string;
  /** 제목 오른쪽에 두는 단추 */
  aside?: ReactNode;
  width?: number;
  onClose: () => void;
  children: ReactNode;
}) {
  const dialog = useDialog(onClose);
  const titleId = useId();
  useEffect(() => {
    dialog.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus();
  }, [dialog]);
  return (
    <div className="fixed inset-0 z-40 overflow-y-auto overscroll-contain">
      <Backdrop onClose={onClose} />
      <div className="pointer-events-none flex min-h-full items-center justify-center p-4 sm:p-6">
        <motion.div
          ref={dialog}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          tabIndex={-1}
          onKeyDown={closeOnEsc(onClose)}
          style={{ maxWidth: width }}
          className="pointer-events-auto relative flex w-full flex-col rounded-[20px] bg-white px-5 pt-6 pb-5 shadow-[0_30px_70px_rgba(0,0,0,0.3)] outline-none sm:px-7 sm:pt-7 sm:pb-6"
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.15, ease: "easeOut" } }}
          transition={{ duration: 0.2, ease: "easeOut" }}
        >
          <div className="mb-5 flex items-center justify-between gap-4">
            <div className="flex min-w-0 flex-col gap-1">
              <h2
                id={titleId}
                className="text-[22px] leading-[1.3] font-extrabold tracking-[-0.035em] break-keep"
              >
                {title}
              </h2>
              {sub && (
                <span className="text-muted text-[14.5px] [overflow-wrap:anywhere]">{sub}</span>
              )}
            </div>
            {aside}
          </div>
          {children}
        </motion.div>
      </div>
    </div>
  );
}

/** 창 아래의 단추 두 개: 왼쪽은 취소, 오른쪽은 하려는 일. */
export function ModalButtons({
  confirm,
  onConfirm,
  onCancel,
  cancel = "취소",
  pending = false,
  disabled = false,
  tone = "primary",
}: {
  confirm: string;
  /** 없으면 폼을 보내는 단추가 된다 */
  onConfirm?: () => void;
  onCancel: () => void;
  cancel?: string;
  pending?: boolean;
  disabled?: boolean;
  tone?: "primary" | "danger";
}) {
  const shape = "press h-[52px] rounded-xl px-3 text-[15.5px] font-bold";
  return (
    <div className="grid grid-cols-[1fr_1.4fr] gap-2 pt-5">
      <button type="button" onClick={onCancel} className={cn(shape, "bg-surface")}>
        {cancel}
      </button>
      <button
        type={onConfirm ? "button" : "submit"}
        onClick={onConfirm}
        disabled={pending || disabled}
        className={cn(
          shape,
          "disabled:bg-line-strong text-white",
          tone === "danger" ? "bg-danger" : "bg-primary",
        )}
      >
        {confirm}
      </button>
    </div>
  );
}

/** 정말 할지 한 번 더 묻는 창. 제목이 묻는 말이다 (시안 A9, A11-1-3). */
export function Ask({
  title,
  confirm,
  tone,
  pending,
  onConfirm,
  onClose,
  cancel,
  children,
}: {
  title: string;
  confirm: string;
  tone?: "primary" | "danger";
  pending?: boolean;
  onConfirm: () => void;
  onClose: () => void;
  cancel?: string;
  /** 무엇이 바뀌는지 보여줄 표 */
  children?: ReactNode;
}) {
  return (
    <Modal title={title} width={children ? 440 : 420} onClose={onClose}>
      {children}
      <div className={children ? undefined : "-mt-5"}>
        <ModalButtons
          confirm={confirm}
          tone={tone}
          pending={pending}
          onConfirm={onConfirm}
          onCancel={onClose}
          cancel={cancel}
        />
      </div>
    </Modal>
  );
}

/** 창 안의 회색 표: 왼쪽에 이름, 오른쪽에 값 (시안 A1-2-1). */
export function Facts({ rows }: { rows: { name: string; value: ReactNode }[] }) {
  return (
    <dl className="bg-surface flex flex-col rounded-[14px] px-4 py-1">
      {rows.map((row) => (
        <div
          key={row.name}
          className="border-line flex min-h-11 items-center justify-between gap-4 border-t py-2 text-[15px] first:border-t-0"
        >
          <dt className="text-muted flex-none">{row.name}</dt>
          <dd className="text-right font-bold break-keep tabular-nums">{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** 하나만 고르는 줄 (시안 A5, A11-1). */
export function RadioRows<T extends string>({
  label,
  name,
  value,
  options,
  onChange,
  tall = false,
}: {
  label: string;
  name: string;
  value: T | null;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  tall?: boolean;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-col gap-[7px]">
      {options.map((option) => {
        const on = option.value === value;
        return (
          <label
            key={option.value}
            className={cn(
              "flex cursor-pointer items-center gap-[11px] rounded-xl px-3.5 text-[15px] transition-colors duration-150 has-focus-visible:outline-2",
              tall ? "min-h-[52px]" : "min-h-[46px]",
              on ? cn(pickedRow, "font-bold") : "bg-surface font-semibold",
            )}
          >
            <input
              type="radio"
              name={name}
              checked={on}
              onChange={() => onChange(option.value)}
              className="border-line-strong checked:border-primary size-5 flex-none appearance-none rounded-full border-2 bg-white transition-[border-width] duration-150 outline-none checked:border-[6px]"
            />
            {option.label}
          </label>
        );
      })}
    </div>
  );
}

/** 오른쪽에서 나오는 창. 목록을 그대로 둔 채 자세한 것을 본다 (시안 A1-6, A12-2). */
export function Drawer({
  title,
  sub,
  width = 400,
  onClose,
  children,
}: {
  title: string;
  sub?: string;
  width?: number;
  onClose: () => void;
  children: ReactNode;
}) {
  const panel = useDialog(onClose);
  const titleId = useId();
  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <Backdrop onClose={onClose} />
      <motion.div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onKeyDown={closeOnEsc(onClose)}
        style={{ maxWidth: width }}
        className="relative flex w-full flex-col gap-6 overflow-y-auto overscroll-contain bg-white p-7 shadow-[-20px_0_50px_rgba(0,0,0,0.2)] outline-none"
        initial={{ x: "100%" }}
        animate={{ x: 0 }}
        exit={{ x: "100%", transition: { duration: 0.15, ease: "easeOut" } }}
        transition={{ duration: 0.25, ease: "easeOut" }}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex min-w-0 flex-col gap-1">
            <h2
              id={titleId}
              className="text-[22px] leading-[1.3] font-extrabold tracking-[-0.035em] break-keep"
            >
              {title}
            </h2>
            {sub && <span className="text-muted text-sm">{sub}</span>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="bg-surface press flex size-9 flex-none items-center justify-center rounded-[10px]"
          >
            <CloseIcon size={18} />
          </button>
        </div>
        {children}
      </motion.div>
    </div>
  );
}
