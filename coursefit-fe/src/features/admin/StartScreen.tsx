"use client";

import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Spinner } from "@/components/ui";
import { LoadError } from "@/components/ui/LoadError";
import { queryKeys } from "@/lib/queryKeys";
import { adminApi } from "./api";

/** /admin: 볼 수 있는 첫 메뉴로 보낸다. 로그인하지 않았으면 로그인 화면으로 간다 (api.ts). */
export function StartScreen() {
  const router = useRouter();
  const me = useQuery({ queryKey: queryKeys.adminMe, queryFn: adminApi.me });
  const first = me.data?.menus[0];
  useEffect(() => {
    if (first) router.replace(`/admin/${first}`);
  }, [first, router]);
  return (
    <div className="mx-auto flex w-full max-w-[480px] flex-1 flex-col justify-center px-6">
      {me.isError ? <LoadError error={me.error} /> : <Spinner />}
    </div>
  );
}
