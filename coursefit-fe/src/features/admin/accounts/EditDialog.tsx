"use client";

import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { errorMessage } from "@/lib/api";
import { toast } from "@/stores/toastStore";
import type { AdminAccount, RoleInput } from "@/types/admin";
import { cn } from "@/utils/cn";
import { dateLabel } from "@/utils/date";
import { adminApi } from "../api";
import { Modal, ModalButtons } from "../components/Modal";
import { TextButton } from "../components/parts";
import { RoleFields } from "./RoleFields";

/** 계정 수정 (시안 A11-1-1, A11-1-2). 내 계정은 비밀번호 링크만 새로 만들 수 있다. */
export function EditDialog({
  account,
  colleges,
  onSaved,
  onLink,
  onRemove,
  onClose,
}: {
  account: AdminAccount;
  colleges: string[];
  onSaved: () => void;
  onLink: (token: string) => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const [role, setRole] = useState<RoleInput>({ role: account.role, college: account.college });
  const save = useMutation({
    mutationFn: () => adminApi.changeAccount(account.id, role),
    onSuccess: onSaved,
    onError: (error) => toast(errorMessage(error)),
  });
  const renew = useMutation({
    mutationFn: () => adminApi.newLink(account.id),
    onSuccess: ({ token }) => onLink(token),
    onError: (error) => toast(errorMessage(error)),
  });
  const same = role.role === account.role && role.college === account.college;
  return (
    <Modal
      title={account.name}
      sub={account.email}
      aside={
        !account.mine && (
          <TextButton tone="danger" onClick={onRemove}>
            계정 삭제
          </TextButton>
        )
      }
      onClose={onClose}
    >
      <div className="flex flex-col gap-5">
        <div
          className={cn(
            "flex min-h-14 items-center justify-between gap-3 rounded-xl py-2 pr-2 pl-3.5",
            account.joined ? "bg-surface" : "bg-warn-soft",
          )}
        >
          {account.joined ? (
            <span className="text-[14.5px] font-bold">비밀번호</span>
          ) : (
            <span className="text-warn flex items-baseline gap-2 text-[14.5px] font-bold">
              초대 보냄
              <span className="text-sm font-medium tabular-nums">
                {dateLabel(account.invited_at)}
              </span>
            </span>
          )}
          <button
            type="button"
            onClick={() => renew.mutate()}
            disabled={renew.isPending}
            className="press h-10 flex-none rounded-[10px] bg-white px-3.5 text-sm font-bold disabled:opacity-60"
          >
            새 링크 만들기
          </button>
        </div>
        {!account.mine && <RoleFields value={role} colleges={colleges} onChange={setRole} />}
      </div>
      {account.mine ? (
        <button
          type="button"
          onClick={onClose}
          className="bg-surface press mt-5 h-[52px] rounded-xl text-[15.5px] font-bold"
        >
          닫기
        </button>
      ) : (
        <ModalButtons
          confirm="저장"
          disabled={same}
          pending={save.isPending}
          onConfirm={() => save.mutate()}
          onCancel={onClose}
        />
      )}
    </Modal>
  );
}
