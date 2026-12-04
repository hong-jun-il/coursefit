import Link from "next/link";

const BACK = "flex size-11 flex-none items-center justify-center text-[22px] font-medium";

/**
 * 한 단계 들어간 화면의 위쪽: 뒤로 가기와 제목.
 * 뒤로 가기는 주소로 가거나(backHref), 화면 안에서 앞 단계로 돌아간다(onBack).
 */
export function SubHeader({
  title,
  backHref,
  onBack,
}: {
  title: string;
  backHref?: string;
  onBack?: () => void;
}) {
  return (
    <header className="sticky top-0 z-10 flex h-11 flex-none items-center gap-1 bg-white px-2 sm:rounded-t-[20px]">
      {onBack ? (
        <button type="button" onClick={onBack} aria-label="뒤로" className={BACK}>
          ‹
        </button>
      ) : (
        <Link href={backHref ?? "/home"} aria-label="뒤로" className={BACK}>
          ‹
        </Link>
      )}
      <h1 className="text-[15px] font-bold">{title}</h1>
    </header>
  );
}
