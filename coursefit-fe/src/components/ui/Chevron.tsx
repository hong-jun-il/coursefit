/** 드롭다운과 정렬 버튼의 아래쪽 꺾쇠. 색은 글자 색을 따른다. */
export function Chevron({ size = 14, className }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M5 7.5l5 5 5-5" />
    </svg>
  );
}
