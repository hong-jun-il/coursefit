import { cn } from "@/utils/cn";

/** 관리자 화면의 로고. 학생 화면과 같은 네모에, 이름은 검게 적는다 (시안 A0, A1). */
export function AdminLogo({ size, badge = false }: { size: number; badge?: boolean }) {
  return (
    <span className={cn("flex items-center", badge ? "gap-[9px]" : "gap-2")}>
      <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className="flex-none">
        <rect width="64" height="64" rx="14" className="fill-primary" />
        <path
          d="M20 52C20 36 44 40 44 25"
          fill="none"
          strokeWidth="7"
          strokeLinecap="round"
          className="stroke-white"
        />
        <circle cx="44" cy="17" r="7.5" strokeWidth="3" className="fill-logo-path stroke-white" />
      </svg>
      <span
        className={cn("font-extrabold tracking-[-0.03em]", badge ? "text-[21px]" : "text-[17px]")}
      >
        한길
      </span>
      {badge && (
        <span className="bg-night-badge rounded-lg px-2.5 py-[5px] text-[13px] font-bold text-white">
          관리자
        </span>
      )}
    </span>
  );
}
