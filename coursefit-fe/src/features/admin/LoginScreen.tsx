"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button, PasswordField, TextField } from "@/components/ui";
import { errorMessage } from "@/lib/api";
import { hangulToKeys } from "@/utils/hangulKeys";
import { adminApi } from "./api";
import { EntryFrame } from "./components/EntryFrame";

/** 관리자 로그인 (시안 A0, A0-1). 비밀번호를 잊으면 전체 관리자에게 새 링크를 받는다. */
export function LoginScreen() {
  const router = useRouter();
  const client = useQueryClient();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [blank, setBlank] = useState(false);
  const login = useMutation({
    mutationFn: (secret: string) => adminApi.login(email.trim(), secret),
    onSuccess: () => {
      // 떠난 화면은 숨겨진 채 남는다. 비밀번호가 거기 남아 있지 않게 비운다
      setPassword("");
      // 이 창에서 앞에 로그인한 관리자의 데이터가 남아 있지 않게 한다
      client.removeQueries({ queryKey: ["admin"] });
      router.replace("/admin");
    },
    onError: () => setPassword(""),
  });
  const error = blank
    ? "이메일과 비밀번호를 입력해 주세요."
    : login.isError
      ? errorMessage(login.error)
      : null;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const missing = !email.trim() || !password;
    setBlank(missing);
    if (missing) return;
    // 한글을 조합하던 중에 엔터를 누르면 한글이 남아 있을 수 있다
    const secret = hangulToKeys(password);
    setPassword(secret);
    login.mutate(secret);
  };

  return (
    <EntryFrame title="관리자 로그인">
      <form onSubmit={submit} noValidate className="flex flex-col gap-7">
        <div className="flex flex-col gap-4">
          <TextField
            label="이메일"
            type="email"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            invalid={error !== null}
          />
          <PasswordField value={password} onChange={setPassword} error={error} />
        </div>
        <Button type="submit" disabled={login.isPending || login.isSuccess}>
          로그인
        </Button>
      </form>
    </EntryFrame>
  );
}
