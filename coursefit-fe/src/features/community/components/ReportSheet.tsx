"use client";

import { useMutation } from "@tanstack/react-query";
import { useId, useState } from "react";
import { BottomSheet, SheetTitle } from "@/components/ui/BottomSheet";
import { errorMessage } from "@/lib/api";
import { toast } from "@/stores/toastStore";
import type { ReportTarget } from "@/types/community";
import { cn } from "@/utils/cn";
import { communityApi } from "../api";

const REASONS = ["욕설 · 비하", "광고 · 홍보", "개인정보 노출", "음란하거나 불쾌한 내용", "기타"];

/** 6b-1 글이나 댓글 신고. */
export function ReportSheet({ target, onClose }: { target: ReportTarget; onClose: () => void }) {
  const group = useId();
  const [reason, setReason] = useState<string | null>(null);
  const [detail, setDetail] = useState("");
  const send = useMutation({
    mutationFn: (picked: string) => communityApi.report(target, picked, detail),
    onSuccess: () => {
      onClose();
      toast("신고했어요");
    },
    onError: (e) => toast(errorMessage(e)),
  });
  const ready = reason !== null && (reason !== "기타" || detail.trim() !== "");
  return (
    <BottomSheet label="신고" onClose={onClose} className="flex flex-col gap-3 px-5 pt-1 pb-[30px]">
      <SheetTitle>이 {target.kind === "post" ? "글" : "댓글"}을 신고할까요?</SheetTitle>
      <div role="radiogroup" aria-label="신고하는 까닭" className="flex flex-col">
        {REASONS.map((r) => (
          <label key={r} className="flex min-h-[52px] cursor-pointer items-center gap-3">
            <input
              type="radio"
              name={group}
              checked={r === reason}
              onChange={() => setReason(r)}
              className="border-line-strong checked:border-primary size-[22px] flex-none appearance-none rounded-full border-2 transition-[border-width] duration-150 checked:border-[7px]"
            />
            <span className="flex flex-col gap-0.5">
              <span className={cn("text-[15px]", r === reason ? "font-bold" : "font-semibold")}>
                {r}
              </span>
              {r === "기타" && <span className="text-muted text-[12.5px]">직접 적어요</span>}
            </span>
          </label>
        ))}
        {reason === "기타" && (
          <input
            value={detail}
            onChange={(e) => setDetail(e.target.value)}
            maxLength={200}
            aria-label="신고하는 까닭"
            className="bg-surface focus:border-primary h-[52px] rounded-[14px] border-2 border-transparent px-4 text-[15px] outline-none focus:bg-white"
          />
        )}
      </div>
      <button
        type="button"
        disabled={!ready || send.isPending}
        onClick={() => reason && send.mutate(reason)}
        className="bg-primary disabled:bg-line-strong h-14 rounded-2xl text-base font-bold text-white transition-colors duration-200"
      >
        신고하기
      </button>
    </BottomSheet>
  );
}
