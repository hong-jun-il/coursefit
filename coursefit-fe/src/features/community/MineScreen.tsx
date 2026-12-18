"use client";

import { AnimatePresence } from "motion/react";
import { useState } from "react";
import { SubHeader } from "@/components/layout/SubHeader";
import { WideHead } from "@/components/layout/WideHead";
import { useIsDesktop } from "@/hooks/useIsDesktop";
import { useRequireStudent } from "@/hooks/useRequireStudent";
import { MineList } from "./components/MineList";
import { NicknameSheet, useCommunityMe } from "./components/Nickname";
import { AvatarButton, ProfilePhotoSheet } from "./components/ProfilePhoto";

/** 6e 내 글. */
export function MineScreen() {
  const studentId = useRequireStudent();
  const [renaming, setRenaming] = useState(false);
  const [picking, setPicking] = useState(false);
  const me = useCommunityMe();
  const desktop = useIsDesktop();
  return (
    // 데스크톱에서는 닉네임과 탭, 글 목록을 흰 카드 하나에 둔다 (시안 8p-1)
    <div
      data-wide
      className="flex flex-1 flex-col lg:gap-[18px] lg:bg-transparent lg:px-7 lg:pt-6 lg:pb-7"
    >
      <div className="contents lg:hidden">
        <SubHeader title="내 글" backHref="/community" />
      </div>
      <WideHead backHref="/community" backLabel="커뮤니티" title="내 글" />
      <div className="contents lg:flex lg:flex-col lg:rounded-[20px] lg:bg-white lg:px-[26px] lg:pt-[22px] lg:pb-2">
        {me.data && (
          <div className="bg-primary-faint mx-4 mt-0.5 mb-2 flex items-center gap-2.5 rounded-2xl py-3 pr-3 pl-3.5 lg:m-0 lg:gap-3 lg:bg-transparent lg:p-0">
            <AvatarButton size={36} src={me.data.avatar_url} onClick={() => setPicking(true)} />
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="truncate text-[15px] font-bold lg:text-[21px] lg:font-extrabold lg:tracking-[-0.02em]">
                {me.data.nickname}
              </span>
              <span className="text-muted text-[12.5px]">{me.data.author}</span>
            </span>
            <button
              type="button"
              onClick={() => setRenaming(true)}
              className="press lg:bg-surface flex min-h-10 flex-none items-center rounded-xl bg-white px-3 text-[13.5px] font-bold shadow-[inset_0_0_0_1px_var(--color-line-thread)] lg:px-4 lg:text-sm lg:shadow-none"
            >
              닉네임 바꾸기
            </button>
          </div>
        )}
        <MineList wide={desktop} enabled={Boolean(studentId)} />
      </div>
      <AnimatePresence>
        {renaming && me.data && (
          <NicknameSheet key="nickname" me={me.data} onClose={() => setRenaming(false)} />
        )}
        {picking && me.data && (
          <ProfilePhotoSheet key="photo" me={me.data} onClose={() => setPicking(false)} />
        )}
      </AnimatePresence>
    </div>
  );
}
