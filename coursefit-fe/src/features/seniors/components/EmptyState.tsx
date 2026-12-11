import type { ReactNode } from "react";

/** 보여줄 로드맵이 없을 때 남은 자리 가운데에 두는 안내와 버튼 (시안 4a-1, 4b-1, 4b-2, 4e-1). */
export function EmptyState({
  title,
  sub,
  children,
}: {
  title: string;
  sub: string;
  /** 다음에 할 일로 가는 버튼이나 링크. 모양은 emptyAction을 쓴다 */
  children: ReactNode;
}) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2 px-8 py-9 text-center">
      <p className="text-[19px] font-extrabold tracking-[-0.02em]">{title}</p>
      <p className="text-muted text-sm leading-[1.55]">{sub}</p>
      <div className="mt-3.5 flex w-full flex-col gap-2">{children}</div>
    </div>
  );
}

/** 안내 아래 버튼의 모양. 화면을 옮기는 것은 Link, 이 화면에서 바꾸는 것은 button이라 모양만 나눠 쓴다. */
export const emptyAction =
  "bg-primary flex min-h-14 w-full items-center justify-center rounded-2xl px-5 py-2 text-base font-bold text-white transition-opacity duration-150 active:opacity-80";

/** 그 아래 두 번째 버튼의 모양. */
export const emptySubAction =
  "flex min-h-[52px] w-full items-center justify-center rounded-2xl bg-white px-5 py-2 text-[15px] font-bold transition-opacity duration-150 active:opacity-70";
