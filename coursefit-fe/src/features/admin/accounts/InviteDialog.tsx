"use client";

import { useMutation } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { TextField } from "@/components/ui";
import { errorMessage } from "@/lib/api";
import type { RoleInput } from "@/types/admin";
import { adminApi } from "../api";
import { Modal, ModalButtons } from "../components/Modal";
import { RoleFields } from "./RoleFields";

/** 관리자 초대 (시안 A11-1). 만들면 비밀번호를 정할 링크가 나온다. */
export function InviteDialog({
  colleges,
  onInvited,
  onClose,
}: {
  colleges: string[];
  onInvited: (email: string, token: string) => void;
  onClose: () => void;
}) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<RoleInput>({ role: "college", college: colleges[0] ?? null });
  const [wrong, setWrong] = useState(false);
  const invite = useMutation({
    mutationFn: () => adminApi.invite({ email: email.trim(), ...role }),
    onSuccess: ({ token }) => onInvited(email.trim(), token),
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const bad = !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim());
    setWrong(bad);
    if (!bad) invite.mutate();
  };
  return (
    <Modal title="관리자 초대" onClose={onClose}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-5">
        <TextField
          label="이메일"
          type="email"
          data-autofocus
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
            setWrong(false);
            invite.reset();
          }}
          error={
            wrong
              ? "이메일을 name@hansung.ac.kr 형식으로 적어 주세요."
              : invite.isError
                ? errorMessage(invite.error)
                : null
          }
        />
        <RoleFields value={role} colleges={colleges} onChange={setRole} />
        <ModalButtons confirm="초대 링크 만들기" pending={invite.isPending} onCancel={onClose} />
      </form>
    </Modal>
  );
}
