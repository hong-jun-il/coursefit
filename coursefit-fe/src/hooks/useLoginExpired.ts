import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useEffectEvent } from "react";
import { ApiError } from "@/lib/api";
import { getStudentId } from "@/lib/session";
import { toast, useToastStore } from "@/stores/toastStore";
import { useSignOut } from "./useSignOut";

const expired = (error: unknown): error is ApiError =>
  error instanceof ApiError && error.status === 401;

/** 학생의 로그인이 필요 없는 화면. 로그인 화면의 401은 비밀번호가 틀렸다는 뜻이고, 관리자는 로그인이 따로다. */
const isOpen = (path: string) =>
  path === "/onboarding" || path === "/my/privacy" || /^\/admin(\/|$)/.test(path);

/**
 * 로그인이 풀린 것(401)을 다룬다. 화면마다 다루지 않도록 앱 전체에 한 번만 둔다 (providers.tsx).
 * 보여줄 것을 받지 못한 화면이면 로그인 화면으로 보낸다. 이미 보고 있는 화면이거나 저장·등록을 하던 중이면
 * 쓰던 글이 사라지지 않게 화면은 두고, 로그인으로 가는 버튼만 띄운다.
 */
export function useLoginExpired(): void {
  const client = useQueryClient();
  const signOut = useSignOut();
  const onExpired = useEffectEvent((error: ApiError, blank: boolean) => {
    if (!getStudentId() || isOpen(window.location.pathname)) return;
    if (blank) {
      useToastStore.getState().hide();
      signOut();
    } else toast(error.message, { label: "로그인", onClick: signOut });
  });

  useEffect(() => {
    const queries = client.getQueryCache().subscribe((event) => {
      if (event.type !== "updated" || event.action.type !== "error") return;
      const { error } = event.action;
      if (expired(error)) onExpired(error, event.query.state.data === undefined);
    });
    // 화면이 스스로 띄운 오류 토스트보다 늦게 불리므로, 버튼이 있는 이 토스트가 남는다
    const mutations = client.getMutationCache().subscribe((event) => {
      if (event.type !== "updated" || event.action.type !== "error") return;
      const { error } = event.action;
      if (expired(error)) onExpired(error, false);
    });
    return () => {
      queries();
      mutations();
    };
  }, [client]);
}
