"use client";

import { motion } from "motion/react";
import { useId } from "react";
import { cn } from "@/utils/cn";

type Tab<T extends string> = { id: T; label: string };

/** 한 줄 구획 탭 (깊게 · 넓게 · 섞기 같은 묶음 전환). */
export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  label,
}: {
  tabs: Tab<T>[];
  value: T;
  onChange: (id: T) => void;
  label: string;
}) {
  // 한 화면에 탭 묶음이 여럿이어도 바탕이 서로 넘어가지 않게 묶음마다 이름을 따로 준다
  const group = useId();
  return (
    <div role="tablist" aria-label={label} className="bg-surface flex gap-1 rounded-[14px] p-1">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={tab.id === value}
          onClick={() => onChange(tab.id)}
          className={cn(
            "relative h-10 flex-1 rounded-[10px] text-sm font-bold transition-colors duration-200",
            tab.id === value ? "text-ink" : "text-muted",
          )}
        >
          {tab.id === value && (
            <motion.span
              layoutId={group}
              aria-hidden="true"
              transition={{ duration: 0.22, ease: "easeOut" }}
              className="absolute inset-0 rounded-[10px] bg-white shadow-sm"
            />
          )}
          <span className="relative">{tab.label}</span>
        </button>
      ))}
    </div>
  );
}
