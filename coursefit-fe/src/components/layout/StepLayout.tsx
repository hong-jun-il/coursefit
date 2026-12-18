import type { ReactNode } from "react";

type Props = {
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  /** 하단에 고정되는 버튼 영역 */
  footer?: ReactNode;
};

/**
 * 한 화면의 본문 뼈대: 큰 제목, 설명, 본문, 하단 버튼. 위쪽 헤더는 온보딩 레이아웃이 맡는다.
 * 데스크톱에서는 제목이 커지고, 단계 화면(온보딩 틀의 data-flow)의 버튼은 오른쪽 아래에 놓인다 (시안 8i, 8j).
 */
export function StepLayout({ title, description, children, footer }: Props) {
  return (
    <>
      <div className="flex flex-col gap-2.5 px-6 pt-6 lg:gap-3 lg:px-0">
        <h1 className="text-[26px] leading-[1.35] font-extrabold tracking-[-0.03em] whitespace-pre-line lg:text-[38px] lg:leading-[1.3] lg:tracking-[-0.04em]">
          {title}
        </h1>
        {description && (
          <p className="text-muted text-[15px] leading-normal lg:text-base lg:leading-[1.6]">
            {description}
          </p>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-3 px-6 pt-6 pb-6 lg:flex-none lg:px-0 lg:pt-[30px] lg:group-data-[flow]/ob:pt-9">
        {children}
      </div>
      {footer && (
        <footer className="sticky bottom-0 flex flex-col gap-3 bg-white px-6 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:rounded-b-[20px] lg:static lg:rounded-none lg:px-0 lg:pb-0 lg:group-data-[flow]/ob:items-end lg:group-data-[flow]/ob:[&>button]:w-[220px]">
          {footer}
        </footer>
      )}
    </>
  );
}
