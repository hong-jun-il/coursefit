import Link from "next/link";
import type { ReactNode } from "react";
import { BackIcon } from "@/components/ui/icons";

/** 뒤로 가기 버튼의 모양. 온보딩 헤더도 같은 것을 쓴다. */
export const backButton = "flex size-11 flex-none items-center justify-center";
/** 뒤로 가기 헤더의 모양. 모든 화면에서 높이 44px로 위에 고정된다. */
export const backHeader =
  "sticky top-0 z-10 flex h-11 flex-none items-center gap-1 bg-white px-2 sm:rounded-t-[20px]";

/**
 * 한 단계 들어간 화면의 위쪽: 뒤로 가기와 제목.
 * 뒤로 가기는 주소로 가거나(backHref), 화면 안에서 앞 단계로 돌아간다(onBack).
 */
export function SubHeader({
  title,
  backHref,
  onBack,
  trailing,
}: {
  title: string;
  backHref?: string;
  onBack?: () => void;
  /** 오른쪽 끝에 두는 버튼 */
  trailing?: ReactNode;
}) {
  return (
    <header className={backHeader}>
      {onBack ? (
        <button type="button" onClick={onBack} aria-label="뒤로" className={backButton}>
          <BackIcon size={22} />
        </button>
      ) : (
        <Link href={backHref ?? "/home"} aria-label="뒤로" className={backButton}>
          <BackIcon size={22} />
        </Link>
      )}
      <h1 className="truncate text-[15px] font-bold">{title}</h1>
      {trailing && <div className="ml-auto flex flex-none">{trailing}</div>}
    </header>
  );
}
