"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence } from "motion/react";
import { useState } from "react";
import { Spinner } from "@/components/ui";
import { LoadError } from "@/components/ui/LoadError";
import { errorMessage } from "@/lib/api";
import { queryKeys } from "@/lib/queryKeys";
import { toast } from "@/stores/toastStore";
import type { AdminAccount, AdminRole } from "@/types/admin";
import { dayWord, timeLabel } from "@/utils/date";
import { adminApi } from "../api";
import { Ask } from "../components/Modal";
import { HeadButton, Page, PageHead, Panel, RoleChip, TextButton } from "../components/parts";
import { EditDialog } from "./EditDialog";
import { InviteDialog } from "./InviteDialog";
import { LinkDialog } from "./LinkDialog";

/** 역할마다 쓸 수 있는 메뉴 */
const ROLE_MENUS: [AdminRole, string][] = [
  ["all", "모든 메뉴 · 자동 작업 실행 · 관리자 초대"],
  ["college", "학부별 졸업요건 · 교육과정 · 수강 수요 · 학생 통계 (담당 단과대만)"],
  ["community", "신고"],
];
const COLUMNS = "grid grid-cols-[minmax(0,1.1fr)_112px_minmax(0,1fr)_96px_36px] items-center gap-3";

const scopeOf = (account: AdminAccount) =>
  account.role === "all" ? "학교 전체" : (account.college ?? "신고");

function seen(account: AdminAccount): string {
  if (!account.seen_at) return "";
  const day = dayWord(account.seen_at);
  return day === "오늘" ? `오늘 ${timeLabel(account.seen_at)}` : day;
}

type Dialog =
  | { kind: "invite" }
  | { kind: "edit"; account: AdminAccount }
  | { kind: "remove"; account: AdminAccount }
  | { kind: "link"; email: string; token: string };

/** 관리자 계정 (시안 A11). 전체 관리자만 본다. 메일을 보내지 않고, 초대 링크를 복사해 직접 전한다. */
export function AccountsScreen() {
  const client = useQueryClient();
  const view = useQuery({ queryKey: queryKeys.adminAccounts, queryFn: adminApi.accounts });
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const close = () => setDialog(null);
  const refresh = () => client.invalidateQueries({ queryKey: queryKeys.adminAccounts });
  const remove = useMutation({
    mutationFn: (account: AdminAccount) => adminApi.removeAccount(account.id),
    onSuccess: async () => {
      close();
      await refresh();
      toast("계정을 삭제했어요");
    },
    onError: (error) => toast(errorMessage(error)),
  });
  /** 비밀번호를 정할 링크가 만들어졌을 때 */
  const showLink = (email: string) => (token: string) => {
    setDialog({ kind: "link", email, token });
    void refresh();
  };

  return (
    <Page>
      <PageHead title="관리자 계정">
        <HeadButton tone="primary" onClick={() => setDialog({ kind: "invite" })}>
          + 관리자 초대
        </HeadButton>
      </PageHead>
      {view.isError && <LoadError error={view.error} />}
      {view.isPending && <Spinner />}
      {view.data && (
        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_260px]">
          <Panel className="relative overflow-x-auto px-5 pt-1.5 pb-2">
            <div role="table" aria-label="관리자 계정" className="min-w-[660px]">
              <div
                role="row"
                className={`${COLUMNS} text-muted min-h-[42px] text-[12.5px] font-bold`}
              >
                <span role="columnheader">이름</span>
                <span role="columnheader">역할</span>
                <span role="columnheader">담당 범위</span>
                <span role="columnheader">마지막 접속</span>
                <span role="columnheader" className="sr-only">
                  수정
                </span>
              </div>
              {view.data.items.map((account) => (
                <div
                  key={account.id}
                  role="row"
                  className={`${COLUMNS} border-surface-2 min-h-16 border-t py-2 text-[14.5px]`}
                >
                  <span role="cell" className="flex min-w-0 flex-col gap-0.5">
                    <span className="font-bold">{account.name}</span>
                    <span className="text-muted text-[13px] [overflow-wrap:anywhere]">
                      {account.email}
                    </span>
                  </span>
                  <span role="cell">
                    <RoleChip role={account.role} />
                  </span>
                  <span role="cell" className="font-semibold break-keep">
                    {scopeOf(account)}
                  </span>
                  <span role="cell" className="tabular-nums">
                    {account.joined ? (
                      <span className="text-muted">{seen(account)}</span>
                    ) : (
                      <span className="text-warn">초대 보냄</span>
                    )}
                  </span>
                  <span role="cell">
                    <TextButton
                      aria-label={`${account.name} 수정`}
                      onClick={() => setDialog({ kind: "edit", account })}
                    >
                      수정
                    </TextButton>
                  </span>
                </div>
              ))}
            </div>
          </Panel>
          <Panel className="flex flex-col gap-3.5 px-5 py-[18px]">
            <h2 className="text-[15px] font-bold">역할별 메뉴</h2>
            {ROLE_MENUS.map(([role, menus]) => (
              <div key={role} className="flex flex-col items-start gap-1.5">
                <RoleChip role={role} />
                <span className="text-body text-[13.5px] leading-[1.45] break-keep">{menus}</span>
              </div>
            ))}
          </Panel>
        </div>
      )}
      <AnimatePresence>
        {dialog?.kind === "invite" && (
          <InviteDialog
            key="invite"
            colleges={view.data?.colleges ?? []}
            onInvited={(email, token) => showLink(email)(token)}
            onClose={close}
          />
        )}
        {dialog?.kind === "edit" && (
          <EditDialog
            key="edit"
            account={dialog.account}
            colleges={view.data?.colleges ?? []}
            onSaved={async () => {
              close();
              await refresh();
              toast("저장했어요");
            }}
            onLink={showLink(dialog.account.email)}
            onRemove={() => setDialog({ kind: "remove", account: dialog.account })}
            onClose={close}
          />
        )}
        {dialog?.kind === "remove" && (
          <Ask
            key="remove"
            title={`${dialog.account.name} 계정을 삭제할까요?`}
            confirm="삭제"
            tone="danger"
            pending={remove.isPending}
            onConfirm={() => remove.mutate(dialog.account)}
            onClose={close}
          />
        )}
        {dialog?.kind === "link" && (
          <LinkDialog key="link" email={dialog.email} token={dialog.token} onClose={close} />
        )}
      </AnimatePresence>
    </Page>
  );
}
