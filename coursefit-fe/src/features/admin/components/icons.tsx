type Props = { className?: string };

const line = {
  fill: "none",
  stroke: "currentColor",
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
} as const;

export function SearchIcon({ className }: Props) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      strokeWidth="1.8"
      {...line}
      className={className}
    >
      <circle cx="7" cy="7" r="4.8" />
      <path d="M10.6 10.6L14 14" />
    </svg>
  );
}

export function CheckIcon({ className }: Props) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 18 18"
      strokeWidth="2.6"
      {...line}
      className={className}
    >
      <path d="M4 9.4l3.4 3.4L14 5.8" />
    </svg>
  );
}

export function LockIcon({ className }: Props) {
  return (
    <svg
      width="12"
      height="13"
      viewBox="0 0 12 13"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path d="M3.4 6V4a2.6 2.6 0 0 1 5.2 0v2" stroke="currentColor" strokeWidth="1.7" />
      <rect x="1.2" y="5.6" width="9.6" height="7" rx="1.8" fill="currentColor" />
    </svg>
  );
}

/** 오른쪽을 가리키는 꺾쇠. 열어 볼 것이 더 있을 때 붙인다 */
export function RightIcon({ className }: Props) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 20 20"
      strokeWidth="2.2"
      {...line}
      className={className}
    >
      <path d="M7.5 5l5 5-5 5" />
    </svg>
  );
}

export function UndoIcon({ className }: Props) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 20 20"
      strokeWidth="1.8"
      {...line}
      className={className}
    >
      <path d="M7 4.5L3.5 8 7 11.5" />
      <path d="M3.8 8h8.4a3.8 3.8 0 0 1 0 7.6H7.5" />
    </svg>
  );
}

/** 끌어서 옮기는 손잡이 */
export function GripIcon({ className }: Props) {
  return (
    <svg
      width="10"
      height="16"
      viewBox="0 0 10 16"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      {[2.5, 8, 13.5].flatMap((y) =>
        [2, 8].map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r="1.5" />),
      )}
    </svg>
  );
}
