import { cn } from "@/utils/cn";

const ACTION = "flex h-11 flex-none items-center rounded-xl text-[13.5px] font-bold";

/** 담기 / 담음 ✓ 버튼. 담은 것을 다시 누르면 뺀다 (onClick이 없으면 누를 수 없다). */
export function AddButton({
  added,
  name,
  disabled,
  onClick,
}: {
  added: boolean;
  /** 화면 낭독기가 읽을 대상 이름 */
  name: string;
  disabled?: boolean;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={added}
      aria-label={`${name} ${added ? "빼기" : "담기"}`}
      disabled={disabled || !onClick}
      onClick={onClick}
      className={cn(
        ACTION,
        "transition-[color,background-color,scale] duration-200 active:scale-[0.96] disabled:active:scale-100",
        added ? "bg-primary px-3.5 text-white" : "bg-primary-soft text-primary-strong px-4",
      )}
    >
      {added ? "담음 ✓" : "담기"}
    </button>
  );
}
