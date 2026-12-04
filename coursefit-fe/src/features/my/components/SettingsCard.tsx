import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/utils/cn";

/** 줄 사이의 구분선은 li가, 누르는 영역은 그 안의 링크나 버튼이 맡는다. */
const ITEM = "border-surface-2 border-t first:border-t-0";
const ROW = "flex min-h-[52px] w-full items-center gap-3 text-left";
const LABEL = "flex-1 text-[15px] font-semibold";

/** MY의 설정 묶음 하나: 작은 제목 아래에 줄이 이어진다. */
export function SettingsCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col rounded-[20px] bg-white px-5 pt-3.5 pb-1.5">
      <h2 className="text-muted pb-1 text-[13.5px] font-bold">{title}</h2>
      <ul className="flex flex-col">{children}</ul>
    </section>
  );
}

/** 다른 화면으로 가는 줄. */
export function LinkRow({ href, label }: { href: string; label: string }) {
  return (
    <li className={ITEM}>
      <Link href={href} className={cn(ROW, "transition-opacity duration-150 active:opacity-60")}>
        <span className={LABEL}>{label}</span>
        <span aria-hidden="true" className="text-muted text-base">
          ›
        </span>
      </Link>
    </li>
  );
}

/** 누르면 바로 동작하는 줄. */
export function ActionRow({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <li className={ITEM}>
      <button
        type="button"
        onClick={onClick}
        className={cn(ROW, "transition-opacity duration-150 active:opacity-60")}
      >
        <span className={LABEL}>{label}</span>
      </button>
    </li>
  );
}

/** 값만 보여주는 줄. */
export function ValueRow({ label, value }: { label: string; value: string }) {
  return (
    <li className={cn(ITEM, ROW)}>
      <span className={LABEL}>{label}</span>
      <span className="text-muted text-[13.5px]">{value}</span>
    </li>
  );
}
