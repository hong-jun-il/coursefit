"use client";

import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { BottomBar } from "@/components/layout/BottomBar";
import { SubHeader } from "@/components/layout/SubHeader";
import { Button } from "@/components/ui";
import { useRequireStudent } from "@/hooks/useRequireStudent";
import { errorMessage } from "@/lib/api";
import { toast } from "@/stores/toastStore";
import { cn } from "@/utils/cn";
import { myApi } from "./api";
import { useSignOut } from "./useSignOut";

/** 탈퇴 전에 확인할 것. 서버의 app/withdraw.py가 지우는 것과 맞춘다. */
const NOTES = [
  "이수내역, 성적, 로드맵, 저장한 선배 로드맵이 모두 삭제되고 되돌릴 수 없어요.",
  "커뮤니티 글과 댓글도 삭제돼요. 답글이 달린 댓글은 '삭제된 댓글이에요'로 보여요.",
];

/** 7o 탈퇴 확인: 탈퇴 전에 확인할 것을 보여주고, 확인 칸을 눌러야 탈퇴할 수 있다. */
export function LeaveScreen() {
  useRequireStudent();
  const router = useRouter();
  const signOut = useSignOut();
  const [checked, setChecked] = useState(false);
  const withdraw = useMutation({
    mutationFn: myApi.withdraw,
    onSuccess: () => {
      signOut();
      toast("탈퇴했어요");
    },
    onError: (e) => toast(errorMessage(e)),
  });
  return (
    <div className="flex flex-1 flex-col bg-white">
      <SubHeader title="탈퇴하기" backHref="/my" />
      <h1 className="px-6 pt-2.5 text-[26px] leading-[1.35] font-extrabold tracking-[-0.03em]">
        정말 탈퇴할까요?
      </h1>
      <section className="bg-danger-soft mx-6 mt-[18px] flex flex-col gap-2.5 rounded-[18px] px-5 py-[18px]">
        <h2 className="text-danger text-[13.5px] font-bold">탈퇴 전 확인해 주세요</h2>
        <ul className="flex flex-col gap-2.5">
          {NOTES.map((line) => (
            <li
              key={line}
              className="flex items-start gap-2.5 text-[14.5px] leading-normal break-keep"
            >
              <span aria-hidden="true" className="bg-danger mt-2 size-1.5 flex-none rounded-full" />
              {line}
            </li>
          ))}
        </ul>
      </section>
      <button
        type="button"
        role="checkbox"
        aria-checked={checked}
        onClick={() => setChecked((c) => !c)}
        className={cn(
          "mx-6 mt-3 flex min-h-[60px] items-center gap-3 rounded-2xl border-[1.5px] px-4 text-left transition-colors duration-200",
          checked ? "border-danger" : "border-line",
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            "flex size-6 flex-none items-center justify-center rounded-full border-[1.5px] text-[13px] font-extrabold text-white transition-colors duration-200",
            checked ? "border-danger bg-danger" : "border-line-strong bg-white",
          )}
        >
          {checked && "✓"}
        </span>
        <span className="flex-1 text-[15px] font-bold">위 내용을 확인했어요</span>
      </button>
      <BottomBar>
        <Button variant="secondary" onClick={() => router.push("/my")}>
          계속 쓸게요
        </Button>
        <button
          type="button"
          disabled={!checked || withdraw.isPending}
          onClick={() => withdraw.mutate()}
          className="bg-danger disabled:bg-line-strong press h-14 w-full rounded-2xl text-base font-bold text-white"
        >
          탈퇴하기
        </button>
      </BottomBar>
    </div>
  );
}
