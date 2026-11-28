import type { ReactNode } from "react";
import { ProgressBar } from "@/components/ui";

type Props = {
  /** 0~1. 주지 않으면 진행 막대를 숨긴다. */
  progress?: number;
  /** 진행 막대 오른쪽에 붙는 글자 (예: 5 / 12) */
  progressText?: string;
  onBack?: () => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  /** 하단에 고정되는 버튼 영역 */
  footer?: ReactNode;
};

/** 온보딩 한 화면의 공통 뼈대: 진행 막대, 큰 제목, 본문, 하단 버튼. */
export function StepLayout({
  progress,
  progressText,
  onBack,
  title,
  description,
  children,
  footer,
}: Props) {
  return (
    <>
      <header className="flex h-11 items-center gap-2.5 pr-6 pl-2">
        {onBack ? (
          <button
            type="button"
            onClick={onBack}
            aria-label="이전 단계로"
            className="text-muted flex size-11 flex-none items-center justify-center text-2xl"
          >
            ‹
          </button>
        ) : (
          <span className="w-4 flex-none" />
        )}
        {progress !== undefined && <ProgressBar value={progress} label="온보딩 진행 정도" />}
        {progressText && (
          <span className="text-muted text-[13px] font-bold tabular-nums">{progressText}</span>
        )}
      </header>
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
