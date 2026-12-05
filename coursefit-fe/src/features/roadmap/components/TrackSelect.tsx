"use client";

import { useEffect, useId, type ReactNode } from "react";
import { cn } from "@/utils/cn";

export type SelectOption = {
  id: string;
  name: string;
  /** 이름 옆의 작은 표시 ("지금 1트랙", "2트랙에서 고름") */
  badge?: string;
  /** 고를 수 없는 줄 */
  disabled?: boolean;
};

const BADGE = "flex-none rounded-md px-1.5 py-0.5 text-[11.5px] font-bold";

/**
 * 3b-1 · 3b-1a 트랙을 고르는 칸. 누르면 아래로 목록이 펼쳐지고, 하나를 고르면 닫힌다.
 * 열고 닫는 상태는 부모가 가진다 (한 번에 하나만 열려 있어야 해서).
 */
export function TrackSelect({
  label,
  value,
  changed,
  options,
  open,
  onOpenChange,
  onSelect,
  footer,
  hint,
}: {
  /** "1트랙", "2트랙" */
  label: string;
  /** 지금 골라져 있는 트랙 */
  value: { id: string; name: string };
  /** 지금 트랙에서 바꿔 보는 중인지 */
  changed: boolean;
  options: SelectOption[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (id: string) => void;
  /** 목록 맨 아래에 붙는 것 (다른 학부 트랙에서 찾기) */
  footer?: ReactNode;
  /** 칸 아래의 설명 */
  hint: string;
}) {
  const listId = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onOpenChange(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onOpenChange]);

  return (
    <div className="flex flex-col gap-2">
      <span className="text-muted text-sm font-bold">{label}</span>
      <div className="relative">
        <button
          type="button"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={listId}
          aria-label={`${label} 고르기, 지금 ${value.name}`}
          onClick={() => onOpenChange(!open)}
          className={cn(
            "flex h-14 w-full items-center gap-2 rounded-[14px] border-[1.5px] bg-white px-4 text-left transition-colors duration-200",
            open ? "border-primary" : "border-line",
          )}
        >
          <span className="min-w-0 truncate text-[15.5px] font-bold">{value.name}</span>
          <span
            className={cn(
              BADGE,
              changed ? "bg-primary-soft text-primary-strong" : "bg-surface text-muted",
            )}
          >
            {changed ? "바꿔보는 중" : "지금 그대로"}
          </span>
          <svg
            width="20"
            height="20"
            viewBox="0 0 20 20"
            fill="none"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className={cn(
              "ml-auto flex-none transition-transform duration-200",
              open ? "stroke-primary rotate-180" : "stroke-muted",
            )}
          >
            <path d="M5 7.5l5 5 5-5" />
          </svg>
        </button>
        {open && (
          <>
            {/* 목록 밖을 누르면 닫힌다 */}
            <button
              type="button"
              aria-label="목록 닫기"
              tabIndex={-1}
              onClick={() => onOpenChange(false)}
              className="fixed inset-0 z-10 cursor-default"
            />
            <div className="border-line absolute inset-x-0 top-[62px] z-20 flex flex-col rounded-[14px] border bg-white p-1.5 shadow-[0_12px_32px_rgba(3,46,110,0.18)]">
              <ul id={listId} role="listbox" aria-label={label} className="flex flex-col">
                {options.map((option) => {
                  const selected = option.id === value.id;
                  return (
                    <li key={option.id} role="option" aria-selected={selected}>
                      <button
                        type="button"
                        disabled={option.disabled}
                        onClick={() => {
                          onSelect(option.id);
                          onOpenChange(false);
                        }}
                        className={cn(
                          "flex min-h-[52px] w-full items-center gap-2 rounded-[10px] px-3 text-left transition-colors duration-150",
                          selected ? "bg-primary-soft" : "active:bg-surface bg-white",
                          option.disabled && "opacity-50",
                        )}
                      >
                        <span
                          className={cn(
                            "min-w-0 truncate text-[15px]",
                            selected ? "text-primary-deep font-bold" : "font-semibold",
                          )}
                        >
                          {option.name}
                        </span>
                        {option.badge && (
                          <span className={cn(BADGE, "bg-surface text-muted")}>{option.badge}</span>
                        )}
                        {selected && (
                          <span
                            aria-hidden="true"
                            className="text-primary ml-auto text-[15px] font-extrabold"
                          >
                            ✓
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
              {footer && <div className="border-surface-2 mt-1 border-t">{footer}</div>}
            </div>
          </>
        )}
      </div>
      <p className="text-muted text-[12.5px] leading-[1.45]">{hint}</p>
    </div>
  );
}
