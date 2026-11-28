import type { ReactNode } from "react";

/** 홈의 흰 카드. 제목 오른쪽에 짧은 설명이나 링크를 둘 수 있다. */
export function HomeCard({
  title,
  aside,
  children,
}: {
  title: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3.5 rounded-[20px] bg-white px-5 py-[18px]">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-base font-bold">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}
