"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { CountBadge } from "@/components/ui/CountBadge";
import { useChatMe } from "@/hooks/useChatMe";
import { cn } from "@/utils/cn";

/** 주요 메뉴. 데스크톱의 왼쪽 메뉴(SideNav)도 같은 것을 쓴다 */
export const TABS: { href: string; label: string; icon: ReactNode }[] = [
  {
    href: "/home",
    label: "홈",
    icon: <path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z" />,
  },
  {
    href: "/roadmap",
    label: "로드맵",
    icon: (
      <>
        <path d="M8 18h5.5a3.5 3.5 0 0 0 0-7h-3a3.5 3.5 0 0 1 0-7H16" fill="none" />
        <circle cx="6" cy="18" r="2" />
        <circle cx="18" cy="4" r="2" />
      </>
    ),
  },
  {
    href: "/timetable",
    label: "시간표",
    icon: (
      <>
        <rect x="4" y="5" width="16" height="15" rx="2.5" />
        <path d="M4 10h16M8.5 3v3.5M15.5 3v3.5M8 14.5h3M13 14.5h3" fill="none" />
      </>
    ),
  },
  {
    href: "/community",
    label: "커뮤니티",
    icon: (
      <>
        <path d="M5 5h14a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-7l-4 3.5V16H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z" />
        <path d="M8.5 9.5h7M8.5 12.5h4.5" fill="none" />
      </>
    ),
  },
  {
    href: "/my",
    label: "MY",
    icon: (
      <>
        <circle cx="12" cy="8.5" r="3.5" />
        <path d="M5 20a7 7 0 0 1 14 0" />
      </>
    ),
  },
];

/** 학생의 메뉴(하단 네브바와 데스크톱의 왼쪽 메뉴)가 없는 화면인지: 로그인 전인 온보딩과 관리자 화면 */
export function isBare(pathname: string): boolean {
  return pathname === "/" || /^\/(onboarding|admin)(\/|$)/.test(pathname);
}

/**
 * 화면 맨 아래에 고정되는 네브바. 최상위 레이아웃에 한 번만 그려져서 페이지를 옮겨도 다시 만들어지지 않는다.
 * 로그인 전인 온보딩에서는 숨긴다. 탭으로 가도 다시 온보딩으로 돌아오기 때문이다. 관리자 화면에는 메뉴가 따로 있다.
 */
export function BottomNav() {
  const pathname = usePathname();
  const unread = useChatMe()?.unread ?? 0;
  if (isBare(pathname)) return null;
  return (
    <nav
      aria-label="주요 메뉴"
      className="border-surface-2 sticky bottom-0 z-10 flex min-h-[84px] flex-none border-t bg-white px-2 pt-2 pb-[max(26px,env(safe-area-inset-bottom))] sm:rounded-b-[20px] lg:hidden"
    >
      {TABS.map((tab) => {
        const active = pathname === tab.href || pathname.startsWith(`${tab.href}/`);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "relative flex flex-1 flex-col items-center justify-center gap-1 text-[11.5px] font-bold transition-colors duration-200",
              active ? "text-primary" : "text-hint",
            )}
          >
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              className={cn(
                "transition-colors duration-200",
                active ? "fill-primary/16 stroke-primary" : "stroke-icon fill-none",
              )}
            >
              {tab.icon}
            </svg>
            {tab.label}
            {tab.href === "/my" && (
              <CountBadge count={unread} className="absolute top-0 left-[calc(50%+4px)]" />
            )}
          </Link>
        );
      })}
    </nav>
  );
}
