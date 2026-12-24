import type { ReactNode } from "react";

type Props = { size?: number; className?: string };

/** 선 아이콘의 공통 틀. 색은 글자 색을 따르고, 크기가 달라도 선은 늘 2px로 보인다. */
function Line({ size = 20, className, children }: Props & { children: ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      {children}
    </svg>
  );
}

/** 닫기, 지우기 */
export function CloseIcon(props: Props) {
  return (
    <Line {...props}>
      <path d="M5.5 5.5l13 13M18.5 5.5l-13 13" vectorEffect="non-scaling-stroke" />
    </Line>
  );
}

/** 빼기, 삭제 */
export function TrashIcon(props: Props) {
  return (
    <Line {...props}>
      <path
        d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l.9 12.5h9.2L17.5 7M10 11v5M14 11v5"
        vectorEffect="non-scaling-stroke"
      />
    </Line>
  );
}

/** 뒤로 */
export function BackIcon(props: Props) {
  return (
    <Line {...props}>
      <path d="M15 5l-7 7 7 7" vectorEffect="non-scaling-stroke" />
    </Line>
  );
}

/** 더보기 */
export function MoreIcon({ size = 20, className }: Props) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <circle cx="5" cy="12" r="2" />
      <circle cx="12" cy="12" r="2" />
      <circle cx="19" cy="12" r="2" />
    </svg>
  );
}

/** 저장, 북마크. 담아 두었으면 채운다 */
export function BookmarkIcon({ size = 22, filled, className }: Props & { filled: boolean }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M7 4h10a1 1 0 0 1 1 1v15l-6-4-6 4V5a1 1 0 0 1 1-1z" />
    </svg>
  );
}
