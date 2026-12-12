"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { toastSoon } from "@/stores/toastStore";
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
export function LinkRow({ href, label }: { href: string; label: string }) {
  return (
    <li className={ITEM}>
      <Link href={href} className={cn(ROW, PRESS, "min-h-[52px]")}>
        <span className={LABEL}>{label}</span>
        {chevron}
      </Link>
    </li>
  );
}

/** 누르면 바로 동작하는 줄. value를 주면 오른쪽에 값과 화살표를 둔다. */
export function ActionRow({
  label,
  value,
  onClick,
}: {
  label: string;
  value?: string;
  onClick: () => void;
}) {
  return (
    <li className={ITEM}>
      <button type="button" onClick={onClick} className={cn(ROW, PRESS, "min-h-[52px]")}>
        <span className={LABEL}>{label}</span>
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

/** 꺼진 스위치의 모양. 아직 동작하지 않는 설정에 쓴다. */
const switchOff = (
  <span
    aria-hidden="true"
    className="bg-line-strong flex h-7 w-12 flex-none items-center rounded-full px-[3px]"
  >
    <span className="size-[22px] rounded-full bg-white" />
  </span>
);

/**
 * 시안에는 있지만 아직 동작하지 않는 줄. 모양은 시안대로 두고, 누르면 준비 중이라는 토스트를 띄운다.
 * trailing으로 오른쪽에 화살표나 스위치를 둔다.
 */
export function SoonRow({
  label,
  detail,
  aside,
  trailing,
  danger,
}: {
  label: string;
  /** 이름 아래의 작은 설명 */
  detail?: string;
  /** 오른쪽의 작은 글 */
  aside?: string;
  trailing?: "chevron" | "switch";
  danger?: boolean;
}) {
  return (
    <li className={ITEM}>
      <button
        type="button"
        onClick={toastSoon}
        className={cn(ROW, PRESS, detail ? "min-h-[60px]" : "min-h-[52px]")}
      >
        <span className="flex flex-1 flex-col gap-0.5">
          <span className={cn("text-[15px] font-semibold", danger && "text-danger")}>{label}</span>
          {detail && <span className="text-muted text-[12.5px]">{detail}</span>}
        </span>
        {aside && <span className="text-muted text-[12.5px]">{aside}</span>}
        {trailing === "chevron" && chevron}
        {trailing === "switch" && switchOff}
      </button>
    </li>
  );
}
