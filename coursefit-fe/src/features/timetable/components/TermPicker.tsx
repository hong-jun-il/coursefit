"use client";

import { motion } from "motion/react";
import { useState } from "react";
import { Chevron } from "@/components/ui/Chevron";
import { AnimatePresence } from "@/components/ui/motion";
import type { TimetableView } from "@/types/timetable";
import { cn } from "@/utils/cn";

/** 보고 있는 학기. 강의시간표가 있는 학기가 여럿이면 눌러서 바꾼다. */
export function TermPicker({
  view,
  onPick,
}: {
  view: TimetableView;
  onPick: (term: string) => void;
}) {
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
