import Link from "next/link";
import type { ReactNode } from "react";
import { BackIcon } from "@/components/ui/icons";

const back =
  "flex items-center gap-1.5 self-start text-sm font-bold transition-opacity duration-150 hover:opacity-70";

/**
 * 데스크톱에서 한 단계 들어간 화면의 머리 (시안 8l~8q): 돌아갈 곳, 큰 제목, 오른쪽의 버튼.
 * 휴대폰에서는 SubHeader가 이 일을 하므로 1024px부터만 보인다.
 * 돌아갈 곳은 주소(backHref)이거나, 화면 안의 앞 단계(onBack)다.
 */
export function WideHead({
  backHref,
  onBack,
  backLabel,
  title,
  right,
}: {
  backHref?: string;
  onBack?: () => void;
  /** 돌아갈 화면의 이름 (예: 홈, MY) */
  backLabel: string;
  title?: string;
  right?: ReactNode;
}) {
  return (
    <div className="hidden flex-col gap-3.5 lg:flex">
      {onBack ? (
        <button type="button" onClick={onBack} className={back}>
          <BackIcon size={18} />
          {backLabel}
        </button>
      ) : (
        <Link href={backHref ?? "/home"} className={back}>
          <BackIcon size={18} />
          {backLabel}
        </Link>
      )}
      {(title || right) && (
        <div className="flex min-h-11 items-center justify-between gap-4">
          {title && <h1 className="text-[26px] font-extrabold tracking-[-0.03em]">{title}</h1>}
          {right}
        </div>
      )}
    </div>
  );
}
