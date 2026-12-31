import type { ReactNode } from "react";
import { cn } from "@/utils/cn";

type Props = {
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  /** 하단에 고정되는 버튼 영역 */
  footer?: ReactNode;
  /** 데스크톱에서 오른쪽에 두는 판 (시안 8k의 트랙 상세). 있으면 왼쪽 404px에 제목·목록·버튼이 온다 */
  aside?: ReactNode;
};

/**
 * 한 화면의 본문 뼈대: 큰 제목, 설명, 본문, 하단 버튼. 위쪽 헤더는 온보딩 레이아웃이 맡는다.
 * 데스크톱에서는 제목이 커지고, 단계 화면(온보딩 틀의 data-flow)의 버튼은 오른쪽 아래에 놓인다 (시안 8i, 8j).
 * aside가 있으면 왼쪽에 목록, 오른쪽에 판을 두는 두 칸이 된다 (시안 8k). 온보딩 틀은 data-split을 보고 넓어진다.
 */
export function StepLayout({ title, description, children, footer, aside }: Props) {
  const split = aside !== undefined;
  const content = (
    <>
      <div
        className={cn(
          "flex flex-col gap-2.5 px-6 pt-6",
          "lg:px-0 lg:group-data-[flow]/ob:pt-2",
          split ? "lg:gap-1.5 lg:pb-1.5" : "lg:gap-3",
        )}
      >
        <h1
          className={cn(
            "text-[26px] leading-[1.35] font-extrabold tracking-[-0.03em] whitespace-pre-line",
            split
              ? "lg:text-[28px] lg:leading-[1.3] lg:tracking-[-0.04em]"
              : "lg:text-[38px] lg:leading-[1.3] lg:tracking-[-0.04em] lg:group-data-[flow]/ob:text-4xl",
          )}
        >
          {title}
        </h1>
        {description && (
          <p
            className={cn(
              "text-muted text-[15px] leading-normal",
              !split && "lg:text-base lg:leading-[1.6]",
            )}
          >
            {description}
          </p>
        )}
      </div>
      <div
        className={cn(
          "flex flex-1 flex-col gap-3 px-6 pt-6 pb-6",
          split
            ? "lg:flex-none lg:gap-2.5 lg:px-0 lg:pt-4 lg:pb-0"
            : "lg:flex-none lg:px-0 lg:pt-[30px] lg:group-data-[flow]/ob:pt-7",
        )}
      >
        {children}
      </div>
      {footer && (
        <footer
          className={cn(
            "sticky bottom-0 flex flex-col gap-3 bg-white px-6 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:rounded-b-[20px]",
            split
              ? "lg:bg-surface lg:rounded-none lg:px-0 lg:pt-4 lg:pb-6"
              : "lg:static lg:rounded-none lg:bg-transparent lg:px-0 lg:pb-0 lg:group-data-[flow]/ob:items-end lg:group-data-[flow]/ob:[&>button]:w-[220px]",
          )}
        >
          {footer}
        </footer>
      )}
    </>
  );
  if (!split) return content;
  return (
    <div
      data-split
      className="flex flex-1 flex-col lg:grid lg:flex-none lg:grid-cols-[404px_minmax(0,1fr)] lg:items-start lg:gap-6"
    >
      <div className="flex flex-1 flex-col">{content}</div>
      {aside}
    </div>
  );
}
