import Link from "next/link";
import { cn } from "@/utils/cn";

/** 홈의 길 그림에서 내 로드맵으로 가는 흰 버튼. 휴대폰과 데스크톱 모두 길 그림의 오른쪽 아래에 둔다 (2026-12-19). */
export function RoadmapLink({ className }: { className?: string }) {
  return (
    <Link
      href="/roadmap"
      className={cn(
        "press flex h-9 flex-none items-center gap-1.5 rounded-xl bg-white pr-3 pl-3.5 text-sm font-bold",
        className,
      )}
    >
      내 로드맵
      <svg
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M9.5 6l6 6-6 6" />
      </svg>
    </Link>
  );
}
