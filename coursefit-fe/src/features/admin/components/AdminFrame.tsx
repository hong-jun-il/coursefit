"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, use, useEffect, useRef, type ReactNode } from "react";
import { Spinner } from "@/components/ui";
import { LoadError } from "@/components/ui/LoadError";
import { useSlide } from "@/hooks/useSlide";
import { errorMessage } from "@/lib/api";
import { queryKeys } from "@/lib/queryKeys";
import { toast } from "@/stores/toastStore";
import type { AdminMe, AdminMenu } from "@/types/admin";
import { cn } from "@/utils/cn";
import { adminApi } from "../api";
import { AdminLogo } from "./AdminLogo";
import { LeaveGate, useLeave } from "./useUnsaved";

const MENUS: Record<AdminMenu, string> = {
  graduation: "졸업요건",
  curriculum: "교육과정",
  demand: "수강 수요",
  stats: "학생 통계",
  reports: "신고",
  jobs: "자동 작업",
  accounts: "관리자 계정",
};

const AdminContext = createContext<AdminMe | null>(null);

/** 로그인한 관리자. AdminFrame 안에서만 쓴다. */
export function useAdmin(): AdminMe {
  const me = use(AdminContext);
  if (!me) throw new Error("AdminFrame 안에서만 쓸 수 있어요.");
  return me;
}

/** 로고 아래에 적는 역할 (시안 A11-2, A11-4) */
const roleLine = (me: AdminMe) =>
  me.role === "all" ? "관리자" : me.role === "college" ? `${me.college} 관리자` : me.name;

/**
 * 관리자 화면의 틀: 왼쪽 메뉴와 본문. 로그인하지 않았으면 로그인 화면으로 보내고(api.ts),
 * 볼 수 없는 메뉴의 주소로 들어오면 볼 수 있는 첫 메뉴로 보낸다.
 */
export function AdminFrame({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  // 다른 화면을 보다가 돌아오면 처리할 신고의 수를 다시 센다
  const query = useQuery({
    queryKey: queryKeys.adminMe,
    queryFn: adminApi.me,
    refetchOnWindowFocus: true,
  });
  const me = query.data;
  const here = pathname.split("/")[2] as AdminMenu;
  const allowed = me?.menus.includes(here);
  const first = me?.menus[0];
  useEffect(() => {
    if (first && !allowed) router.replace(`/admin/${first}`);
  }, [first, allowed, router]);
  // 좁은 화면에서는 메뉴가 옆으로 넘어간다. 고른 메뉴가 화면 밖에 있지 않게 한다
  const menus = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const on = menus.current?.querySelector<HTMLElement>("[aria-current=page]");
    if (on) menus.current?.scrollTo({ left: on.offsetLeft - 24 });
  }, [here, allowed]);
  const slide = useSlide();
  const logout = useMutation({
    mutationFn: adminApi.logout,
    // 화면을 새로 열어 받아 둔 데이터를 모두 비운다
    onSuccess: () => window.location.replace("/admin/login"),
    onError: (error) => toast(errorMessage(error)),
  });

  // 역할이 바뀌었거나 다른 탭에서 다른 관리자로 로그인했으면, 앞사람의 데이터가 남지 않게 새로 연다
  const who = me && [me.email, me.role, me.college].join(" ");
  const before = useRef(who);
  useEffect(() => {
    if (before.current && who && before.current !== who) window.location.reload();
    before.current = who;
  }, [who]);

  if (!me || !allowed) {
    return (
      <div className="mx-auto flex w-full max-w-[480px] flex-1 flex-col justify-center px-6">
        {query.isError ? <LoadError error={query.error} /> : <Spinner />}
      </div>
    );
  }
  return (
    <AdminContext value={me}>
      <LeaveGate>
        <div className="bg-surface flex flex-1 flex-col lg:flex-row lg:items-start">
          <nav
            aria-label="관리자 메뉴"
            className="border-line sticky top-0 z-10 flex flex-none flex-col gap-3 border-b bg-white px-4 pt-4 pb-2 lg:h-dvh lg:w-[220px] lg:gap-5 lg:border-r lg:border-b-0 lg:px-3.5 lg:py-6"
          >
            <div className="flex items-start justify-between gap-4 lg:px-2.5">
              <div className="flex flex-col gap-0.5">
                <AdminLogo size={24} />
                <span
                  className={cn(
                    "text-[12.5px]",
                    me.role === "all" ? "text-muted font-semibold" : "text-success-deep font-bold",
                  )}
                >
                  {roleLine(me)}
                </span>
              </div>
              <LogoutButton
                className="lg:hidden"
                logout={logout.mutate}
                pending={logout.isPending}
              />
            </div>
            <div
              ref={menus}
              className="relative isolate -mx-1 flex gap-0.5 overflow-x-auto px-1 lg:flex-col"
            >
              {me.menus.map((menu) => {
                const on = menu === here;
                return (
                  <Link
                    key={menu}
                    href={`/admin/${menu}`}
                    aria-current={on ? "page" : undefined}
                    className={cn(
                      "relative flex h-[42px] flex-none items-center justify-between gap-2 rounded-[10px] px-3 text-[14.5px] whitespace-nowrap transition-colors duration-200",
                      on ? "text-primary-deep font-bold" : "hover:bg-surface font-semibold",
                    )}
                  >
                    {on && (
                      <span
                        ref={slide}
                        aria-hidden="true"
                        className="bg-primary-soft absolute inset-0 -z-1 rounded-[10px]"
                      />
                    )}
                    <span>{MENUS[menu]}</span>
                    {menu === "reports" && me.reports > 0 && (
                      <span className="bg-danger flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-xs font-extrabold text-white tabular-nums">
                        <span className="sr-only">처리할 신고 </span>
                        {me.reports}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
            <div className="border-surface-2 mt-auto hidden items-center justify-between gap-2 border-t px-2.5 pt-3.5 lg:flex">
              <span className="min-w-0 text-sm font-bold break-keep">{me.name}</span>
              <LogoutButton logout={logout.mutate} pending={logout.isPending} />
            </div>
          </nav>
          <div className="flex w-full min-w-0 flex-1 flex-col lg:min-h-dvh">{children}</div>
        </div>
      </LeaveGate>
    </AdminContext>
  );
}

function LogoutButton({
  logout,
  pending,
  className,
}: {
  logout: () => void;
  pending: boolean;
  className?: string;
}) {
  const leave = useLeave();
  return (
    <button
      type="button"
      onClick={() => leave(logout)}
      disabled={pending}
      className={cn(
        "text-muted relative flex-none text-[13px] font-semibold transition-opacity duration-150 after:absolute after:-inset-x-2.5 after:-inset-y-3 active:opacity-60",
        className,
      )}
    >
      로그아웃
    </button>
  );
}
