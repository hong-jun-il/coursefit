"use client";

import {
  createContext,
  use,
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { useSlide } from "@/hooks/useSlide";
import type { AdminRole } from "@/types/admin";
import { cn } from "@/utils/cn";
import { LockIcon, SearchIcon } from "./icons";

export const ROLE_NAMES: Record<AdminRole, string> = {
  all: "전체 관리자",
  college: "단과대 관리자",
  community: "커뮤니티 운영",
};

/** 화면 하나의 바깥 틀: 여백과 줄 사이. 아주 넓은 화면에서도 표가 옆으로 길게 늘어나지 않게 멈춘다. */
export function Page({ children }: { children: ReactNode }) {
  return (
    <div className="flex w-full max-w-[1320px] flex-1 flex-col gap-4 px-4 py-6 lg:px-8 lg:py-7">
      {children}
    </div>
  );
}

/** 화면 제목과 오른쪽 위의 단추. */
export function PageHead({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex min-h-[42px] flex-wrap items-end justify-between gap-x-4 gap-y-3">
      <h1 className="text-2xl font-extrabold tracking-[-0.03em]">{title}</h1>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

const HeadSlot = createContext<HTMLElement | null>(null);

/**
 * 제목 줄과, 그 아래에서 볼 것을 고르는 줄(탭이나 고르는 칸). 다른 것을 골라도 이 두 줄은 그대로 있고,
 * 오른쪽 위의 단추만 그 아래의 화면이 HeadActions로 넣는다.
 */
export function TabbedPage({
  title,
  bar,
  children,
}: {
  title: string;
  bar: ReactNode;
  children: ReactNode;
}) {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  return (
    <Page>
      <PageHead title={title}>
        <span ref={setSlot} className="contents" />
      </PageHead>
      {bar}
      <HeadSlot value={slot}>{children}</HeadSlot>
    </Page>
  );
}

/** TabbedPage의 오른쪽 위에 단추를 넣는다. */
export function HeadActions({ children }: { children: ReactNode }) {
  const slot = use(HeadSlot);
  return slot && createPortal(children, slot);
}

const HEAD_TONES = {
  plain: "border-line bg-white border",
  primary:
    "bg-primary text-white disabled:bg-track-soft disabled:text-muted aria-disabled:bg-track-soft aria-disabled:text-muted aria-disabled:scale-100!",
};
export const headButton = (tone: keyof typeof HEAD_TONES = "plain") =>
  cn(
    "press flex h-[42px] flex-none items-center rounded-[10px] px-4 text-sm font-bold whitespace-nowrap",
    HEAD_TONES[tone],
  );

export function HeadButton({
  tone,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: keyof typeof HEAD_TONES }) {
  return <button type="button" className={headButton(tone)} {...rest} />;
}

/** 줄이나 표 안의 글자 단추 (수정, 넣기, 이때로 되돌리기). */
export function TextButton({
  tone = "primary",
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: "primary" | "danger" }) {
  return (
    <button
      type="button"
      className={cn(
        "relative flex-none text-[13.5px] font-bold transition-opacity duration-150 after:absolute after:-inset-x-2 after:-inset-y-2.5 active:opacity-60 disabled:opacity-60",
        tone === "danger" ? "text-danger" : "text-primary-strong",
        className,
      )}
      {...rest}
    />
  );
}

export type LineTab<T extends string> = {
  id: T;
  label: string;
  count?: number;
  /** 볼 수만 있고 고칠 수 없는 탭 */
  locked?: boolean;
  /** 수를 빨갛게 보일지 (처리할 신고) */
  alert?: boolean;
};

/** 밑줄로 고른 것을 나타내는 탭. lg는 화면을 나누는 탭, md는 카드 안의 탭이다. */
export function LineTabs<T extends string>({
  label,
  tabs,
  value,
  onChange,
  size = "lg",
  className,
}: {
  label: string;
  tabs: LineTab<T>[];
  value: T;
  onChange: (id: T) => void;
  size?: "lg" | "md";
  className?: string;
}) {
  const slide = useSlide();
  const big = size === "lg";
  return (
    <div
      role="tablist"
      aria-label={label}
      className={cn(
        "border-line flex border-b",
        big ? "border-line-chip gap-[26px]" : "gap-[22px]",
        className,
      )}
    >
      {tabs.map((tab) => {
        const on = tab.id === value;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onChange(tab.id)}
            className={cn(
              "relative -mb-px flex items-center gap-[7px] whitespace-nowrap transition-colors duration-200",
              big ? "px-0.5 pt-1 pb-3 text-[17px]" : "h-[50px] text-[15px]",
              on
                ? cn("text-ink", big ? "font-extrabold" : "font-bold")
                : "text-muted font-semibold",
            )}
          >
            {tab.locked && <LockIcon />}
            {tab.label}
            {tab.count !== undefined && (
              <span
                className={cn(
                  "text-sm font-extrabold tabular-nums",
                  tab.alert && tab.count > 0 ? "text-danger" : on && "text-primary-strong",
                )}
              >
                {tab.count.toLocaleString()}
              </span>
            )}
            {on && (
              <span
                ref={slide}
                aria-hidden="true"
                className={cn("bg-ink absolute inset-x-0 bottom-0", big ? "h-[3px]" : "h-0.5")}
              />
            )}
          </button>
        );
      })}
    </div>
  );
}

/** 몇 가지 가운데 하나를 고르는 단추 묶음 (추천 · 필수, 한 활동 · 계획한 활동). */
export function Segment<T extends string>({
  label,
  options,
  value,
  onChange,
  tone = "dark",
  fill = false,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  /** 회색 바탕 위에 놓으면 dark, 흰 창 안에 놓으면 light */
  tone?: "dark" | "light";
  /** 너비를 다 쓰고 똑같이 나눌지 */
  fill?: boolean;
}) {
  const slide = useSlide();
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn(
        "isolate flex gap-0.5 rounded-[10px] p-[3px]",
        tone === "dark" ? "bg-track" : "bg-surface",
        !fill && "flex-none",
      )}
    >
      {options.map((option) => {
        const on = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(option.value)}
            className={cn(
              "relative flex h-9 items-center justify-center rounded-lg px-3.5 text-sm whitespace-nowrap transition-colors duration-200",
              fill && "flex-1",
              on ? "text-ink font-bold" : "text-body font-semibold",
            )}
          >
            {on && (
              <span
                ref={slide}
                aria-hidden="true"
                className="absolute inset-0 -z-1 rounded-lg bg-white shadow-[0_0_0_1px_var(--color-line)]"
              />
            )}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

/** 목록에서 찾는 칸. label은 화면 낭독기가 읽고, 칸에도 옅게 보인다. */
export function SearchBox({
  label,
  value,
  onChange,
  soft = false,
  className,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, "onChange" | "value"> & {
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** 흰 카드나 창 안에 놓을 때. 테두리 없이 회색 바탕이다 */
  soft?: boolean;
}) {
  return (
    <label
      className={cn(
        "focus-within:border-primary flex items-center gap-2 rounded-[10px] border px-3.5 transition-colors duration-200",
        soft ? "bg-surface border-transparent" : "border-line h-[42px] bg-white",
        className,
      )}
    >
      <SearchIcon className="text-muted flex-none" />
      <input
        type="search"
        aria-label={label}
        placeholder={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="placeholder:text-muted min-w-0 flex-1 bg-transparent text-base outline-none sm:text-sm [&::-webkit-search-cancel-button]:hidden"
        {...rest}
      />
    </label>
  );
}

/** 목록에서 고른 줄: 옅은 파란 바탕과 파란 테두리 */
export const pickedRow = "bg-primary-soft shadow-[inset_0_0_0_1.5px_var(--color-primary)]";

/** 흰 카드. */
export function Panel({ className, children }: { className?: string; children: ReactNode }) {
  return <section className={cn("rounded-[14px] bg-white", className)}>{children}</section>;
}

const ROLE_TONES: Record<AdminRole, string> = {
  all: "bg-primary-soft text-primary-deep",
  college: "bg-tt5 text-success-deep",
  community: "bg-surface text-muted",
};

export function RoleChip({ role }: { role: AdminRole }) {
  return (
    <span
      className={cn(
        "inline-flex flex-none rounded-[7px] px-[9px] py-1 text-[12.5px] font-bold",
        ROLE_TONES[role],
      )}
    >
      {ROLE_NAMES[role]}
    </span>
  );
}

/**
 * 왼쪽에 목록, 오른쪽에 고른 것의 자세한 내용. 긴 목록의 아래쪽을 골라도 보이게 오른쪽은 화면을 따라 내려온다.
 * 좁은 화면에서는 아래로 쌓이고, 고르면 그쪽으로 옮겨 간다 (picked가 바뀔 때).
 */
export function ListAndDetail({
  list,
  detail,
  picked,
}: {
  list: ReactNode;
  detail: ReactNode;
  /** 사람이 고른 것. 아직 고르지 않았으면 null */
  picked: string | null;
}) {
  const side = useRef<HTMLDivElement>(null);
  // 떠난 화면이 다시 나타날 때도 effect가 돈다. 그때는 고른 것이 그대로이므로 화면을 옮기지 않는다
  const shown = useRef(picked);
  useEffect(() => {
    if (picked === shown.current) return;
    shown.current = picked;
    if (picked === null) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    side.current?.scrollIntoView({ block: "nearest", behavior: still ? "auto" : "smooth" });
  }, [picked]);
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_240px] xl:grid-cols-[minmax(0,1fr)_300px]">
      {list}
      <div
        ref={side}
        className="scroll-my-6 lg:sticky lg:top-7 lg:max-h-[calc(100dvh-56px)] lg:overflow-y-auto lg:overscroll-contain lg:rounded-[14px]"
      >
        {detail}
      </div>
    </div>
  );
}

/** 다른 것을 골라 새 값을 기다리는 동안, 앞의 값을 흐리게 두어 아직 바뀌지 않은 것을 알린다. */
export function Waiting({ on, children }: { on: boolean; children: ReactNode }) {
  return (
    <div
      aria-busy={on}
      inert={on}
      className={cn("transition-opacity duration-200", on && "opacity-40 delay-150")}
    >
      {children}
    </div>
  );
}

/** 목록이 비었을 때. */
export function Empty({ children }: { children: string }) {
  return (
    <p className="text-muted flex flex-1 items-center justify-center px-6 py-24 text-center text-[17px] font-bold">
      {children}
    </p>
  );
}

/** 가장 큰 값을 다 채운 것으로 보고 그린 가로 막대. 옆에 수가 적혀 있어 읽어 주지 않는다. */
export function Bar({
  value,
  max,
  track = false,
  className = "h-2",
}: {
  value: number;
  max: number;
  /** 바탕을 깔지 */
  track?: boolean;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "block min-w-0 flex-1 overflow-hidden",
        track && "bg-surface-2 rounded",
        className,
      )}
    >
      <span
        className={cn(
          "bg-primary block h-full transition-[width] duration-300 ease-out",
          track ? "rounded" : "rounded-r",
        )}
        style={{ width: `${max > 0 ? (value / max) * 100 : 0}%` }}
      />
    </span>
  );
}
