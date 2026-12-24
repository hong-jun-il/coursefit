"use client";

import { motion } from "motion/react";
import { useState } from "react";
import { cn } from "@/utils/cn";
import { MoreIcon } from "./icons";
import { AnimatePresence } from "./motion";

export type PopItem = {
  label: string;
  /** 이름 아래의 짧은 설명 */
  sub?: string;
  danger?: boolean;
  onClick: () => void;
};

/** ⋯ 버튼. 누르면 바로 옆에 작은 메뉴가 뜬다 (시안 3c-3). */
export function PopMenu({
  label,
  items,
  up = false,
  disabled = false,
}: {
  /** 화면 낭독기가 읽을 이름 (예: 로드맵 2 메뉴) */
  label: string;
  items: PopItem[];
  /** 아래에 자리가 없으면 위로 띄운다 */
  up?: boolean;
  /** 앞서 누른 일이 끝날 때까지 열지 못하게 한다 */
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div
      className="relative flex-none"
      onKeyDown={(event) => {
        if (!open || event.key !== "Escape") return;
        event.stopPropagation(); // 시트까지 닫히지 않게 한다
        setOpen(false);
      }}
    >
      <button
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
        className={cn(
          "flex size-10 items-center justify-center rounded-[10px] transition-colors duration-150",
          open ? "bg-surface-2 text-ink" : "text-muted",
        )}
      >
        <MoreIcon />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div key="menu" exit={{ opacity: 0, transition: { duration: 0.1 } }}>
            {/* 바깥을 누르면 닫힌다 */}
            <button
              type="button"
              tabIndex={-1}
              aria-hidden="true"
              onClick={() => setOpen(false)}
              className="fixed inset-0 z-10 cursor-default"
            />
            <motion.div
              role="menu"
              aria-label={label}
              initial={{ opacity: 0, scale: 0.96, y: up ? 4 : -4 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ duration: 0.15, ease: "easeOut" }}
              className={cn(
                "absolute right-0 z-20 flex w-[232px] flex-col rounded-[14px] bg-white py-1 shadow-[0_0_0_1px_rgba(3,46,110,0.06),0_12px_32px_rgba(3,46,110,0.22)]",
                up ? "bottom-full mb-1 origin-bottom-right" : "top-full mt-1 origin-top-right",
              )}
            >
              {items.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpen(false);
                    item.onClick();
                  }}
                  className={cn(
                    "border-surface-2 flex flex-col justify-center gap-0.5 border-t px-3.5 text-left transition-opacity duration-150 first:border-t-0 active:opacity-60",
                    item.sub ? "min-h-14 py-2" : "min-h-[46px]",
                    item.danger && "text-danger",
                  )}
                >
                  <span className="text-[15px] font-semibold">{item.label}</span>
                  {item.sub && <span className="text-muted text-xs">{item.sub}</span>}
                </button>
              ))}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
