"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { usePathname } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Avatar } from "@/components/ui/Avatar";
import { CountBadge } from "@/components/ui/CountBadge";
import { Logo } from "@/components/ui/Logo";
import { communityApi } from "@/features/community/api";
import { myApi } from "@/features/my/api";
import { useChatMe } from "@/hooks/useChatMe";
import { useSideFolded } from "@/hooks/useSideFolded";
import { useStudentId } from "@/hooks/useStudentId";
import { queryKeys } from "@/lib/queryKeys";
import { cn } from "@/utils/cn";
import { TABS } from "./BottomNav";

/**
 * 데스크톱의 왼쪽 메뉴 (시안 8). 하단 네브바와 같은 탭을 세로로 놓고, 맨 아래에 내 사진과 이름을 둔다.
 * 로고 오른쪽의 단추로 접으면 아이콘만 남고, 접은 뒤에는 로고 자리가 펼치기 단추가 된다. 네브바처럼 최상위 레이아웃에 한 번만 그려지고, 로그인 전인 온보딩에서는 숨긴다.
 */
export function SideNav() {
  const pathname = usePathname();
  const studentId = useStudentId();
  const hidden = pathname === "/" || pathname.startsWith("/onboarding");
  const on = Boolean(studentId) && !hidden;
  const me = useQuery({ queryKey: queryKeys.me, queryFn: myApi.view, enabled: on, retry: false });
  const photo = useQuery({
    queryKey: queryKeys.communityMe,
    queryFn: communityApi.me,
    enabled: on,
    retry: false,
  });
  const unread = useChatMe()?.unread ?? 0;
  const [folded, setFolded] = useSideFolded();
  // 접어 둔 채로 다시 들어왔을 때, 펼친 모양에서 줄어드는 움직임이 보이지 않게 첫 화면이 그려진 뒤에만 전환을 켠다
  const [moving, setMoving] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setMoving(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  if (hidden) return null;
  const student = me.data?.student;
  const glide = moving && "duration-[250ms] ease-out motion-reduce:transition-none";
  const fade = cn("whitespace-nowrap transition-opacity duration-200", folded && "opacity-0");
  return (
    // 화면에 붙어 있는(sticky) 메뉴라, 고른 바탕의 자리를 이 틀 안에서만 잰다(layoutRoot).
    // 그러지 않으면 스크롤한 채 다른 메뉴로 갈 때 맨 위로 올라간 만큼 바탕이 엉뚱한 곳에서 날아온다
    <motion.nav
      layoutRoot
      data-side-nav
      data-folded={folded ? "" : undefined}
      aria-label="주요 메뉴"
      className={cn(
        "border-surface-2 sticky top-0 z-20 hidden h-dvh flex-none border-r bg-white transition-[width] lg:block",
        glide,
        folded ? "w-[72px]" : "w-[208px]",
      )}
    >
      <div className="flex h-full flex-col gap-1 overflow-hidden px-3.5 pt-6 pb-5">
        {/*
          로고는 펼쳤을 때도 접었을 때도 같은 자리에 있다 (아래 탭의 아이콘과 같은 줄).
          펼쳤을 때는 오른쪽 끝에 접기 단추가 있고, 접었을 때는 로고에 마우스를 올리면 그 자리가 펼치기 단추로 바뀐다.
        */}
        <div className="relative flex h-11 flex-none items-center pb-1">
          <Link
            href="/home"
            aria-label="한길 홈"
            aria-hidden={folded || undefined}
            tabIndex={folded ? -1 : undefined}
            className="flex h-10 flex-none items-center pl-2"
          >
            <Logo compact={folded} />
          </Link>
          {folded ? (
            // 두 단추에 key를 따로 준다. 같은 자리의 button이라 React가 하나를 고쳐 쓰면, 바탕색과 자리가 바뀌는 것이 그대로 보인다
            <button
              key="unfold"
              type="button"
              aria-label="메뉴 펼치기"
              aria-expanded={false}
              title="메뉴 펼치기"
              onClick={() => setFolded(false)}
              // 로고 위에 겹쳐 두고, 바로 이 자리에 마우스를 올렸을 때만 로고를 덮는다.
              // 머리 줄 전체에 반응하면 접는 동안(마우스가 아직 오른쪽에 있을 때) 로고와 겹쳐 번쩍인다
              className="text-muted bg-surface absolute top-0 left-0 flex h-10 w-11 items-center justify-center rounded-xl opacity-0 transition-opacity duration-150 hover:opacity-100 focus-visible:opacity-100"
            >
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <rect x="3.5" y="5" width="17" height="14" rx="3" />
                <path d="M9.5 5v14" />
              </svg>
            </button>
          ) : (
            <button
              key="fold"
              type="button"
              aria-label="메뉴 접기"
              aria-expanded
              title="메뉴 접기"
              onClick={() => setFolded(true)}
              className="text-icon hover:bg-surface hover:text-ink -mr-1 ml-auto flex size-9 flex-none items-center justify-center rounded-[10px] transition-colors duration-200"
            >
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <rect x="3.5" y="5" width="17" height="14" rx="3" />
                <path d="M9.5 5v14" />
              </svg>
            </button>
          )}
        </div>
        {TABS.map((tab) => {
          const active = pathname === tab.href || pathname.startsWith(`${tab.href}/`);
          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={active ? "page" : undefined}
              // 접었을 때는 글자가 가려지므로 마우스를 올리면 이름이 뜨게 한다
              title={folded ? tab.label : undefined}
              className={cn(
                "relative flex h-11 flex-none items-center gap-3 overflow-hidden rounded-xl px-[11px] text-[15px] transition-[width,color,background-color]",
                glide || "duration-200",
                folded ? "w-11" : "w-full",
                active
                  ? "text-primary-strong font-bold"
                  : "text-muted hover:bg-surface font-semibold",
              )}
            >
              {active && (
                <motion.span
                  layoutId="side-nav"
                  aria-hidden="true"
                  transition={{ duration: 0.22, ease: "easeOut" }}
                  className="bg-primary-soft absolute inset-0 rounded-xl"
                />
              )}
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                className={cn(
                  "relative flex-none transition-colors duration-200",
                  active ? "fill-primary/16 stroke-primary" : "stroke-icon fill-none",
                )}
              >
                {tab.icon}
              </svg>
              <span className={cn("relative", fade)}>{tab.label}</span>
              {tab.href === "/my" && unread > 0 && (
                <>
                  <CountBadge count={unread} className={cn("relative ml-auto", fade)} />
                  {/* 접으면 숫자를 둘 자리가 없어 아이콘 위의 점으로 알린다 */}
                  <span
                    aria-hidden="true"
                    className={cn(
                      "bg-danger absolute top-2 left-[27px] size-2 rounded-full transition-opacity duration-200",
                      !folded && "opacity-0",
                    )}
                  />
                </>
              )}
            </Link>
          );
        })}
        {student && (
          <Link
            href="/my"
            aria-label={`${student.name}님, MY로 가기`}
            className="mt-auto flex items-center gap-2.5 px-1 pt-3"
          >
            <Avatar size={36} src={photo.data?.avatar_url ?? null} />
            <span aria-hidden="true" className={cn("flex min-w-0 flex-col gap-px", fade)}>
              <span className="text-sm font-bold">{student.name}님</span>
              <span className="text-muted text-xs">
                {student.year}학년 {student.term}학기
              </span>
            </span>
          </Link>
        )}
      </div>
    </motion.nav>
  );
}
