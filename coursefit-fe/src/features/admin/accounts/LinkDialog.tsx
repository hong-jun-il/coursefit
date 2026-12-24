"use client";

import { useRef } from "react";
import { toast } from "@/stores/toastStore";
import { dateLabel } from "@/utils/date";
import { Facts, Modal, ModalButtons } from "../components/Modal";

const KEEP_DAYS = 7;

/** 비밀번호를 정할 링크. 이 창을 닫으면 다시 볼 수 없어서, 필요하면 새로 만든다. */
export function LinkDialog({
  email,
  token,
  onClose,
}: {
  email: string;
  token: string;
  onClose: () => void;
}) {
  const field = useRef<HTMLInputElement>(null);
  const link = `${window.location.origin}/admin/join#${token}`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      toast("링크를 복사했어요");
    } catch {
      field.current?.select(); // 복사할 수 없는 브라우저에서는 직접 복사하게 골라 둔다
    }
  };
  return (
    <Modal title="비밀번호 정하는 링크" onClose={onClose}>
      <div className="flex flex-col gap-3">
        <input
          ref={field}
          readOnly
          aria-label="링크"
          value={link}
          onFocus={(event) => event.target.select()}
          className="bg-surface h-12 w-full rounded-xl px-3.5 text-base font-semibold text-ellipsis outline-none sm:text-sm"
        />
        <Facts
          rows={[
            { name: "받는 사람", value: email },
            {
              name: "유효 기간",
              // 창을 띄운 때부터 센다. 서버도 링크를 만든 때부터 7일을 센다
              value: `${dateLabel(new Date(new Date().getTime() + KEEP_DAYS * 86_400_000).toISOString())}까지`,
            },
          ]}
        />
      </div>
      <ModalButtons
        confirm="링크 복사"
        onConfirm={() => void copy()}
        onCancel={onClose}
        cancel="닫기"
      />
    </Modal>
  );
}
