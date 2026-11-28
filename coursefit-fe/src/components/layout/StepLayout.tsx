import type { ReactNode } from "react";

type Props = {
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  /** 하단에 고정되는 버튼 영역 */
  footer?: ReactNode;
};

/** 한 화면의 본문 뼈대: 큰 제목, 설명, 본문, 하단 버튼. 위쪽 헤더는 온보딩 레이아웃이 맡는다. */
export function StepLayout({ title, description, children, footer }: Props) {
  return (
    <>
      <div className="flex flex-col gap-2.5 px-6 pt-6">
        <h1 className="text-[26px] leading-[1.35] font-extrabold tracking-[-0.03em] whitespace-pre-line">
          {title}
        </h1>
        {description && <p className="text-muted text-[15px] leading-normal">{description}</p>}
      </div>
      <div className="flex flex-1 flex-col gap-3 px-6 pt-6 pb-6">{children}</div>
      {footer && (
        <footer className="sticky bottom-0 flex flex-col gap-3 bg-white px-6 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:rounded-b-[20px]">
          {footer}
        </footer>
      )}
    </>
  );
}
