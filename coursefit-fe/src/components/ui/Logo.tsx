import { cn } from "@/utils/cn";

/**
 * 한길 로고 (시안 8의 왼쪽 메뉴): 졸업까지 이어지는 길을 그린 파란 네모와 이름.
 * 네모는 app/icon.svg와 같은 그림이다. compact면 이름을 흐려 네모만 남긴다 (접은 메뉴).
 */
export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="flex items-center gap-2">
      <svg width="28" height="28" viewBox="0 0 64 64" aria-hidden="true" className="flex-none">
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
        className={cn(
          "text-primary text-xl font-extrabold tracking-[-0.03em] whitespace-nowrap transition-opacity duration-200",
          compact && "opacity-0",
        )}
      >
        한길
      </span>
    </span>
  );
}
