"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { CountBadge } from "@/components/ui/CountBadge";
import { cn } from "@/utils/cn";

/**
 * 줄 사이의 구분선은 누르는 영역(링크나 버튼)의 위쪽 테두리로 긋는다.
 * 시안처럼 줄 높이(52px)에 선이 포함되게 하려는 것이다. 첫 줄에는 선이 없다.
 */
const ITEM = "group";
const ROW =
  "border-surface-2 flex w-full items-center gap-3 border-t text-left group-first:border-t-0";
const PRESS = "transition-opacity duration-150 active:opacity-60";
const LABEL = "flex-1 text-[15px] font-semibold";

const chevron = (
  <span aria-hidden="true" className="text-muted text-base">
    ›
  </span>
);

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
export function LinkRow({
  href,
  label,
  unread = 0,
}: {
  href: string;
  label: string;
  /** 그 화면에 있는 안 읽은 메시지 수 */
  unread?: number;
}) {
  return (
    <li className={ITEM}>
      <Link href={href} className={cn(ROW, PRESS, "min-h-[52px]")}>
        <span className={LABEL}>{label}</span>
        <CountBadge count={unread} />
        {chevron}
      </Link>
    </li>
  );
}

/** 누르면 바로 동작하는 줄. value를 주면 오른쪽에 값과 화살표를 둔다. */
export function ActionRow({
  label,
  value,
  aside,
  danger,
  onClick,
}: {
  label: string;
  value?: string;
  /** 오른쪽의 작은 글 */
  aside?: string;
  danger?: boolean;
  onClick: () => void;
}) {
  return (
    <li className={ITEM}>
      <button type="button" onClick={onClick} className={cn(ROW, PRESS, "min-h-[52px]")}>
        <span className={cn(LABEL, danger && "text-danger")}>{label}</span>
        {aside && <span className="text-muted text-[12.5px]">{aside}</span>}
        {value !== undefined && (
          <>
            <span className="text-muted text-[13.5px]">{value}</span>
            {chevron}
          </>
        )}
      </button>
    </li>
  );
}

/** 값만 보여주는 줄. */
export function ValueRow({ label, value }: { label: string; value: string }) {
  return (
    <li className="border-surface-2 flex min-h-[52px] w-full items-center gap-3 border-t first:border-t-0">
      <span className={LABEL}>{label}</span>
      <span className="text-muted text-[13.5px]">{value}</span>
    </li>
  );
}
