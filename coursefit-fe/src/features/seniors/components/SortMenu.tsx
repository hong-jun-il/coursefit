import { motion } from "motion/react";
import { useState } from "react";
import { Chevron } from "@/components/ui/Chevron";
import { AnimatePresence } from "@/components/ui/motion";
import type { RankingSort } from "@/types/seniors";
import { cn } from "@/utils/cn";

const SORTS: { id: RankingSort; label: string }[] = [
  { id: "saves", label: "저장순" },
  { id: "recent", label: "최신순" },
];

/** "저장순 ⌄". 누르면 바로 아래에 정렬을 고르는 작은 메뉴가 뜬다. */
export function SortMenu({
  value,
  onChange,
}: {
  value: RankingSort;
  onChange: (sort: RankingSort) => void;
}) {
  const [open, setOpen] = useState(false);
  const current = SORTS.find((sort) => sort.id === value) ?? SORTS[0];
  return (
    <div
      className="relative flex-none"
      onKeyDown={(event) => {
        if (event.key === "Escape") setOpen(false);
      }}
    >
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`정렬: ${current.label}`}
        onClick={() => setOpen((prev) => !prev)}
        className="flex h-11 items-center gap-1 pl-2 text-[13.5px] font-bold whitespace-nowrap transition-opacity duration-150 active:opacity-60 lg:text-sm"
      >
        {current.label}
        <Chevron />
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
              aria-label="정렬"
              initial={{ opacity: 0, scale: 0.96, y: -4 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ duration: 0.15, ease: "easeOut" }}
              className="absolute top-full right-0 z-20 flex w-[140px] origin-top-right flex-col rounded-[14px] bg-white py-1 shadow-[0_0_0_1px_rgba(3,46,110,0.06),0_12px_32px_rgba(3,46,110,0.22)]"
            >
              {SORTS.map((sort) => (
                <button
                  key={sort.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={sort.id === value}
                  onClick={() => {
                    setOpen(false);
                    onChange(sort.id);
                  }}
                  className={cn(
                    "border-surface-2 flex min-h-[46px] items-center justify-between border-t px-3.5 text-left text-[15px] font-semibold transition-opacity duration-150 first:border-t-0 active:opacity-60",
                    sort.id === value && "text-primary-strong",
                  )}
                >
                  {sort.label}
                  {sort.id === value && <span aria-hidden="true">✓</span>}
                </button>
              ))}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
