"use client";

import { motion } from "motion/react";
import { useEffect, useId, useRef, useState } from "react";
import { Chevron } from "@/components/ui/Chevron";
import { CloseIcon } from "@/components/ui/icons";
import { AnimatePresence } from "@/components/ui/motion";
import type { DockGroup, DockRow } from "@/types/roadmap";
import { cn } from "@/utils/cn";
import { shortUnitName } from "@/utils/korean";

const TAG: Record<Exclude<DockRow["kind"], "plain">, string> = {
  전필: "bg-danger-soft text-danger",
  전기: "bg-success-soft text-success-deep",
  전선: "bg-grad-soft text-grad",
  교양: "bg-primary-soft text-primary-strong",
};

const short = (r: DockRow) => r.done + r.planned < r.required;
const pct = (v: number, max: number) => `${Math.max(0, Math.min(100, (v / max) * 100))}%`;

/** 학사모 (Tabler school 아이콘과 같은 모양) */
function Cap() {
  return (
    <svg
      width="26"
      height="26"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M22 9 12 5 2 9l10 4 10-4v6" />
      <path d="M6 10.6V16a6 3 0 0 0 12 0v-5.4" />
    </svg>
  );
}

function Row({ row }: { row: DockRow }) {
  const miss = short(row);
  const total = row.done + row.planned;
  return (
    <li className="grid grid-cols-[52px_minmax(0,1fr)_76px] items-center gap-2.5">
      {row.kind === "plain" ? (
        <span className="text-[13px] font-semibold">{row.label}</span>
      ) : (
        <span
          className={cn(
            "rounded-full py-[3px] text-center text-[11.5px] leading-none font-extrabold",
            TAG[row.kind],
          )}
        >
          {row.label}
        </span>
      )}
      <span
        role="img"
        aria-label={`${row.label} ${row.required}${row.unit ?? "학점"} 중 이수 ${row.done}, 계획 ${row.planned}`}
        className="bg-track flex h-[7px] overflow-hidden rounded-full"
      >
        <span className="bg-primary h-full" style={{ width: pct(row.done, row.required) }} />
        <span
          className="bg-primary-light h-full"
          style={{ width: pct(Math.min(row.planned, row.required - row.done), row.required) }}
        />
      </span>
      <span className="text-muted text-right text-[12.5px] tabular-nums">
        <span className={cn(miss && "text-danger font-extrabold")}>{total}</span>/{row.required}
        {row.unit}
        {!miss && <span className="text-success"> ✓</span>}
      </span>
    </li>
  );
}

/** 묶음마다의 요건 줄과 "이수·계획" 범례. 휴대폰의 펼친 카드와 데스크톱의 오른쪽 칸이 함께 쓴다. */
function Groups({ groups }: { groups: DockGroup[] }) {
  return (
    <>
      {groups.map((group, i) => (
        <div key={group.title ?? i} className="flex flex-col gap-[7px]">
          {group.title && (
            <span className="text-muted text-[12.5px] font-bold">{shortUnitName(group.title)}</span>
          )}
          <ul className="flex flex-col gap-[7px]">
            {group.rows.map((row) => (
              <Row key={row.label} row={row} />
            ))}
          </ul>
        </div>
      ))}
      <div className="text-muted flex gap-3 text-xs">
        <span className="flex items-center gap-1">
          <span className="bg-primary size-2 rounded-[2px]" />
          이수
        </span>
        <span className="flex items-center gap-1">
          <span className="bg-primary-light size-2 rounded-[2px]" />
          계획
        </span>
      </div>
    </>
  );
}

/** 계획으로도 못 채우는 요건의 수 */
export function missingCount(groups: DockGroup[]): number {
  return groups.flatMap((g) => g.rows).filter(short).length;
}

/** 데스크톱의 내 로드맵에서 "졸업요건" 단추 아래에 띄우는 카드. 단추로 열고 닫는다. */
export function RequirementPanel({
  groups,
  roadmapName,
  onClose,
}: {
  groups: DockGroup[];
  roadmapName: string;
  onClose: () => void;
}) {
  return (
    <section
      aria-label="졸업요건"
      className="relative flex flex-col gap-3.5 rounded-[22px] bg-white px-4 pt-3.5 pb-4"
    >
      <div className="flex min-h-11 items-center gap-2 pr-9">
        <h2 className="text-base font-extrabold">졸업요건</h2>
        <span className="text-muted min-w-0 truncate text-[12.5px]">{roadmapName}</span>
      </div>
      <button
        type="button"
        aria-label="졸업요건 닫기"
        onClick={onClose}
        className="text-muted hover:bg-surface absolute top-3 right-2.5 flex size-11 items-center justify-center rounded-full transition-colors duration-200"
      >
        <CloseIcon size={20} />
      </button>
      <Groups groups={groups} />
    </section>
  );
}

/**
 * 로드맵 오른쪽 아래(네브바 위)에 고정된 학사모 버튼. 누르면 그 자리에서 졸업요건 카드로 펼쳐진다.
 * 숫자는 계획으로도 못 채우는 요건 수다. 부모는 position: relative(앱에서는 네브바 위 영역)여야 한다.
 */
export function RequirementDock({
  groups,
  roadmapName,
}: {
  groups: DockGroup[];
  /** 보고 있는 로드맵의 이름. 카드 머리에 "졸업요건" 옆으로 쓴다 */
  roadmapName: string;
}) {
  const [open, setOpen] = useState(false);
  const cardId = useId();
  const missing = missingCount(groups);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  // 펼치고 접을 때 누르던 버튼이 사라지므로 초점을 남는 버튼으로 옮긴다
  const header = useRef<HTMLButtonElement>(null);
  const cap = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(open);
  useEffect(() => {
    if (wasOpen.current === open) return;
    wasOpen.current = open;
    (open ? header : cap).current?.focus({ preventScroll: true });
  }, [open]);

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      <AnimatePresence initial={false}>
        {open && (
          <motion.section
            key="card"
            id={cardId}
            aria-label="졸업요건"
            className="pointer-events-auto absolute right-3 bottom-3 left-3 flex max-h-[calc(100%-24px)] flex-col gap-3.5 overflow-y-auto overscroll-contain rounded-[22px] bg-white px-4 pt-3.5 pb-4 shadow-[0_0_0_1px_var(--color-surface-2),0_16px_40px_rgba(23,25,28,.18)]"
            // 버튼이 있는 오른쪽 아래 모서리에서 자라난다
            style={{ transformOrigin: "right bottom" }}
            initial={{ opacity: 0, scale: 0.4 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.4, transition: { duration: 0.15, ease: "easeOut" } }}
            transition={{ duration: 0.22, ease: "easeOut" }}
          >
            <button
              ref={header}
              type="button"
              onClick={() => setOpen(false)}
              aria-controls={cardId}
              aria-expanded="true"
              className="flex min-h-11 items-center gap-2 text-left"
            >
              <span className="text-base font-extrabold">졸업요건</span>
              <span className="text-muted min-w-0 truncate text-[12.5px]">{roadmapName}</span>
              <Chevron size={18} className="text-hint ml-auto" />
            </button>
            <Groups groups={groups} />
          </motion.section>
        )}
      </AnimatePresence>
      <motion.button
        ref={cap}
        type="button"
        // 펼친 동안에는 보이지 않으므로 눌리지도 않게 한다
        inert={open}
        onClick={() => setOpen(true)}
        aria-label={missing > 0 ? `졸업요건, ${missing}개 남음` : "졸업요건, 모두 채움"}
        aria-expanded={open}
        aria-controls={cardId}
        className="text-primary-strong pointer-events-auto absolute right-3 bottom-3 flex size-[52px] items-center justify-center rounded-2xl bg-white shadow-[0_0_0_1px_var(--color-surface-2),0_6px_16px_rgba(23,25,28,.16)]"
        animate={{ opacity: open ? 0 : 1, scale: open ? 0.6 : 1 }}
        transition={{ duration: 0.18 }}
      >
        <Cap />
        {/* 모자라면 빨간 숫자, 계획으로 다 채우면 초록 체크 */}
        <span
          className={cn(
            "absolute -top-1.5 -right-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-[5px] text-[11px] font-extrabold text-white transition-colors duration-200",
            missing > 0 ? "bg-danger" : "bg-success",
          )}
        >
          {missing > 0 ? missing : "✓"}
        </span>
      </motion.button>
    </div>
  );
}
