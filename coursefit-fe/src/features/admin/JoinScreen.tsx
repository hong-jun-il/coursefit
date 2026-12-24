"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore, type FormEvent } from "react";
import { Button, PasswordField, Spinner } from "@/components/ui";
import { LoadError } from "@/components/ui/LoadError";
import { ApiError, errorMessage } from "@/lib/api";
import type { AdminBrief } from "@/types/admin";
import { hangulToKeys } from "@/utils/hangulKeys";
import { adminApi } from "./api";
import { EntryFrame } from "./components/EntryFrame";
import { RoleChip } from "./components/parts";

const SHORTEST = 8;

function onHash(change: () => void): () => void {
  window.addEventListener("hashchange", change);
  return () => window.removeEventListener("hashchange", change);
}

/**
 * 비밀번호 정하기 (시안 A0-4). 전체 관리자가 준 링크로 들어온다.
 * 링크에 든 값은 주소의 # 뒤에 있어 서버의 접속 기록에 남지 않는다.
 */
export function JoinScreen() {
  const token = useSyncExternalStore(
    onHash,
    () => window.location.hash.slice(1),
    () => null,
  );
  const account = useQuery({
    queryKey: ["admin", "link", token],
    queryFn: () => adminApi.link(token ?? ""),
    enabled: Boolean(token),
    gcTime: 0,
  });
  const invalid =
    token === "" || (account.error instanceof ApiError && account.error.status === 404);
  if (invalid) {
    return (
      <EntryFrame title="이 링크는 쓸 수 없어요">
        <Link
          href="/admin/login"
          className="bg-primary press flex min-h-14 items-center justify-center rounded-2xl text-[17px] font-bold text-white"
        >
          로그인하러 가기
        </Link>
      </EntryFrame>
    );
  }
  return (
    <EntryFrame title="비밀번호 정하기">
      {account.isError ? (
        <LoadError error={account.error} />
      ) : account.data && token ? (
        <PasswordForm token={token} account={account.data} />
      ) : (
        <Spinner />
      )}
    </EntryFrame>
  );
}

function PasswordForm({ token, account }: { token: string; account: AdminBrief }) {
  const router = useRouter();
  const client = useQueryClient();
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [problem, setProblem] = useState<{ first?: string; second?: string }>({});
  const save = useMutation({
    mutationFn: () => adminApi.setPassword(token, hangulToKeys(password)),
    onSuccess: () => {
      setPassword("");
      setAgain("");
      client.removeQueries({ queryKey: ["admin"] });
      router.replace("/admin");
    },
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (password.length < SHORTEST) {
      return setProblem({ first: `비밀번호를 ${SHORTEST}자 이상으로 정해 주세요.` });
    }
    if (hangulToKeys(password) !== hangulToKeys(again)) {
      return setProblem({ second: "두 비밀번호가 서로 달라요. 다시 입력해 주세요." });
    }
    setProblem({});
    save.mutate();
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-7">
      <div className="flex flex-col gap-4">
        <div className="bg-surface flex min-h-[72px] items-center justify-between gap-3 rounded-[14px] px-[18px] py-3.5">
          <span className="flex min-w-0 flex-col gap-[3px]">
            <span className="text-base font-extrabold">{account.name}</span>
            <span className="text-muted text-[13.5px] [overflow-wrap:anywhere]">
              {account.email}
            </span>
          </span>
          <RoleChip role={account.role} />
        </div>
        {/* 비밀번호 관리자가 어느 계정의 비밀번호인지 알게 한다 */}
        <input type="email" autoComplete="username" value={account.email} readOnly hidden />
        <PasswordField
          value={password}
          onChange={setPassword}
          hint={`${SHORTEST}자 이상`}
          autoComplete="new-password"
          error={problem.first ?? null}
        />
        <PasswordField
          label="비밀번호 확인"
          value={again}
          onChange={setAgain}
          autoComplete="new-password"
          error={problem.second ?? (save.isError ? errorMessage(save.error) : null)}
        />
      </div>
      <Button type="submit" disabled={save.isPending || save.isSuccess}>
        시작하기
      </Button>
    </form>
  );
}
