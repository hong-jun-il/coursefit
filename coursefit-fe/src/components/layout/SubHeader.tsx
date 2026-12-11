import Link from "next/link";
import { cn } from "@/utils/cn";

const BACK = "flex size-11 flex-none items-center justify-center text-[22px] font-medium";

/**
 * 한 단계 들어간 화면의 위쪽: 뒤로 가기와 제목.
 * 뒤로 가기는 주소로 가거나(backHref), 화면 안에서 앞 단계로 돌아간다(onBack).
 */
export function SubHeader({
  title,
  backHref,
  onBack,
  tall = false,
}: {
  title: string;
  backHref?: string;
  onBack?: () => void;
  /** 회색 바탕 화면에 쓰는, 아래에 선이 있는 큰 헤더 */
  tall?: boolean;
}) {
  return (
    <header
      className={cn(
        "sticky top-0 z-10 flex flex-none items-center gap-1 bg-white px-2 sm:rounded-t-[20px]",
        tall ? "border-surface-2 h-[52px] border-b" : "h-11",
      )}
    >
      {onBack ? (
        <button type="button" onClick={onBack} aria-label="뒤로" className={BACK}>
          ‹
        </button>
      ) : (
        <Link href={backHref ?? "/home"} aria-label="뒤로" className={BACK}>
          ‹
        </Link>
      )}
      <h1 className={tall ? "text-[17px] font-extrabold" : "text-[15px] font-bold"}>{title}</h1>
    </header>
  );
}
