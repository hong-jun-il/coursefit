import { cn } from "@/utils/cn";

/** 트랙 카드의 "자세히 ›". 카드를 고르는 것과 따로 눌린다. */
export function DetailLink({
  name,
  onClick,
  className,
}: {
  /** 화면 낭독기가 읽을 트랙 이름 */
  name: string;
  onClick: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${name} 자세히`}
      className={cn(
        "text-primary-strong flex h-11 flex-none items-center text-[13.5px] font-bold transition-opacity duration-150 active:opacity-60",
        className,
      )}
    >
      자세히 ›
    </button>
  );
}
