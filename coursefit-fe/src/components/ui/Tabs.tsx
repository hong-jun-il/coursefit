"use client";

import { useSlide } from "@/hooks/useSlide";
import { cn } from "@/utils/cn";

type Tab<T extends string> = { id: T; label: string };

/** 한 줄 구획 탭 (깊게 · 넓게 · 섞기 같은 묶음 전환). 회색 바탕인 데스크톱의 온보딩 단계에서는 바탕보다 진하게 깐다. */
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
  const slide = useSlide();
  return (
    <div
      role="tablist"
      aria-label={label}
      className="bg-surface lg:group-data-[flow]/ob:bg-track isolate flex gap-1 rounded-[14px] p-1"
    >
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={tab.id === value}
          onClick={() => onChange(tab.id)}
          className={cn(
            "relative h-10 flex-1 rounded-[10px] text-sm font-bold whitespace-nowrap transition-colors duration-200",
            tab.id === value ? "text-ink" : "text-muted",
          )}
        >
          {tab.id === value && (
            <span
              ref={slide}
              aria-hidden="true"
              className="absolute inset-0 -z-1 rounded-[10px] bg-white shadow-sm"
            />
          )}
          {tab.label}
        </button>
      ))}
    </div>
  );
}
