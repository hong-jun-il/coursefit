"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Chevron } from "@/components/ui";
import { cn } from "@/utils/cn";
import { CheckIcon, LockIcon, SearchIcon } from "./icons";
import { Popup } from "./Popup";

export type Choice<T> = { value: T; label: string };
export type ChoiceGroup<T> = { label?: string; items: Choice<T>[] };

const SIZES = {
  md: "border-line h-[42px] rounded-[10px] px-3.5 text-sm font-semibold",
  lg: "border-line-chip h-[46px] rounded-xl pr-3.5 pl-4 text-[15.5px] font-bold",
  field: "border-line-chip h-[46px] rounded-[10px] px-3 text-[13.5px] font-semibold",
};

/** 띄어쓰기와 가운뎃점을 빼고 찾는다 ("기업경제"로 "기업ㆍ경제분석트랙"을 찾는다) */
const plain = (text: string) => text.toLowerCase().replace(/[\sㆍ·・]/g, "");

/** 하나를 고르는 칸. 누르면 목록이 뜬다. searchable이면 목록 위에 찾는 칸을 둔다 (시안 A1-3-1). */
export function Picker<T extends string | number | null>({
  label,
  value,
  groups,
  onChange,
  searchable = false,
  size = "md",
  className,
}: {
  /** 화면 낭독기가 읽을 이름 (예: 학부) */
  label: string;
  value: T;
  groups: ChoiceGroup<T>[];
  onChange: (value: T) => void;
  searchable?: boolean;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [word, setWord] = useState("");
  const [active, setActive] = useState(0);
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);

  const shown = groups
    .map((g) => ({ ...g, items: g.items.filter((i) => plain(i.label).includes(plain(word))) }))
    .filter((g) => g.items.length > 0);
  const flat = shown.flatMap((g) => g.items);
  const current = groups.flatMap((g) => g.items).find((i) => i.value === value);

  // 뜨면 찾는 칸이나 목록으로 초점을 옮긴다
  useEffect(() => {
    if (!open) return;
    (field.current ?? list.current)?.focus({ preventScroll: true });
    // 창 안에서 열었을 때, 목록의 아래쪽이 화면 밖으로 나가면 끌어 올린다
    list.current?.parentElement?.scrollIntoView({ block: "nearest" });
  }, [open]);
  // 위아래 키로 옮긴 자리가 목록 밖이면 따라간다
  useEffect(() => {
    if (open) document.getElementById(`${id}-${active}`)?.scrollIntoView({ block: "nearest" });
  }, [open, active, id]);

  const show = () => {
    setWord("");
    setActive(
      Math.max(
        0,
        groups.flatMap((g) => g.items).findIndex((i) => i.value === value),
      ),
    );
    setOpen(true);
  };
  const close = () => {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  };
  const pick = (choice: Choice<T> | undefined) => {
    if (!choice) return;
    close();
    if (choice.value !== value) onChange(choice.value);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return;
    const moves: Record<string, number> = {
      ArrowDown: Math.min(active + 1, flat.length - 1),
      ArrowUp: Math.max(active - 1, 0),
      ...(searchable ? {} : { Home: 0, End: flat.length - 1 }),
    };
    if (event.key in moves) {
      event.preventDefault();
      setActive(moves[event.key]);
    } else if (event.key === "Enter" || (event.key === " " && !searchable)) {
      event.preventDefault();
      pick(flat[active]);
    } else if (event.key === "Tab") {
      setOpen(false);
    }
  };

  return (
    <div className={cn("relative flex-none", className)}>
      <button
        ref={trigger}
        type="button"
        aria-label={`${label}: ${current?.label ?? "고르기"}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={show}
        onKeyDown={(event) => {
          if (event.key !== "ArrowDown") return;
          event.preventDefault();
          show();
        }}
        className={cn(
          "press flex w-full items-center justify-between gap-2 border bg-white whitespace-nowrap",
          SIZES[size],
          open && "border-primary ring-primary ring-1",
        )}
      >
        <span className="truncate">{current?.label ?? "고르기"}</span>
        <Chevron
          size={14}
          className={cn("text-muted flex-none transition-transform", open && "rotate-180")}
        />
      </button>
      <Popup
        open={open}
        onClose={close}
        className={cn("left-0", searchable ? "w-[320px] p-2.5" : "min-w-full p-1.5")}
      >
        {searchable && (
          <label className="bg-surface mb-1 flex h-[42px] items-center gap-2 rounded-[10px] px-3">
            <SearchIcon className="text-muted flex-none" />
            <input
              ref={field}
              role="combobox"
              aria-label={`${label} 검색`}
              aria-expanded="true"
              aria-controls={`${id}-list`}
              aria-activedescendant={flat[active] && `${id}-${active}`}
              value={word}
              placeholder="검색"
              onChange={(event) => {
                setWord(event.target.value);
                setActive(0);
              }}
              onKeyDown={onKeyDown}
              className="placeholder:text-muted min-w-0 flex-1 bg-transparent text-base outline-none sm:text-[14.5px]"
            />
          </label>
        )}
        <div
          ref={list}
          id={`${id}-list`}
          role="listbox"
          aria-label={label}
          tabIndex={-1}
          aria-activedescendant={flat[active] && `${id}-${active}`}
          onKeyDown={onKeyDown}
          className="max-h-[min(520px,60dvh)] overflow-y-auto overscroll-contain outline-none"
        >
          {shown.map((group, g) => (
            <div key={group.label ?? g} role="group" aria-label={group.label}>
              {group.label && (
                <span className="text-muted block px-3 pt-2.5 pb-1 text-[13px] font-bold">
                  {group.label}
                </span>
              )}
              {group.items.map((choice) => {
                const at = flat.indexOf(choice);
                const chosen = choice.value === value;
                return (
                  <button
                    key={String(choice.value)}
                    id={`${id}-${at}`}
                    type="button"
                    role="option"
                    aria-selected={chosen}
                    tabIndex={-1}
                    onMouseMove={() => at !== active && setActive(at)}
                    onClick={() => pick(choice)}
                    className={cn(
                      "flex min-h-10 w-full items-center justify-between gap-3 rounded-[9px] px-3 text-left",
                      size === "lg" || searchable ? "text-[15px]" : "text-[14.5px]",
                      chosen
                        ? "bg-primary-soft text-primary-deep font-bold"
                        : cn("font-semibold", at === active && "bg-surface"),
                    )}
                  >
                    <span className="whitespace-nowrap">{choice.label}</span>
                    {chosen && <CheckIcon className="text-primary flex-none" />}
                  </button>
                );
              })}
            </div>
          ))}
          {flat.length === 0 && (
            <p className="text-muted px-3 py-4 text-center text-sm">검색 결과가 없어요</p>
          )}
        </div>
      </Popup>
    </div>
  );
}

/** 바꿀 수 없는 고르는 칸: 단과대 관리자가 맡은 단과대 (시안 A11-2). */
export function LockedChoice({ children, size = "md" }: { children: string; size?: "md" | "lg" }) {
  return (
    <span
      className={cn(
        "bg-track-soft text-body flex flex-none items-center gap-2.5 whitespace-nowrap",
        size === "lg"
          ? "h-[46px] rounded-xl px-4 text-[15.5px] font-bold"
          : "h-[42px] rounded-[10px] px-3.5 text-sm font-semibold",
      )}
    >
      <LockIcon className="text-muted" />
      {children}
    </span>
  );
}
