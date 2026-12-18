"use client";

import { AnimatePresence } from "motion/react";
import { useState } from "react";
import { SubHeader } from "@/components/layout/SubHeader";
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
  return (
    <div className="flex flex-1 flex-col">
      <SubHeader title="내 글" backHref="/community" />
      {me.data && (
        <div className="bg-primary-faint mx-4 mt-0.5 mb-2 flex items-center gap-2.5 rounded-2xl py-3 pr-3 pl-3.5">
          <AvatarButton size={36} src={me.data.avatar_url} onClick={() => setPicking(true)} />
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="truncate text-[15px] font-bold">{me.data.nickname}</span>
            <span className="text-muted text-[12.5px]">{me.data.author}</span>
          </span>
          <button
            type="button"
            onClick={() => setRenaming(true)}
            className="press flex min-h-10 flex-none items-center rounded-xl bg-white px-3 text-[13.5px] font-bold shadow-[inset_0_0_0_1px_var(--color-line-thread)]"
          >
            닉네임 바꾸기
          </button>
        </div>
      )}
      <MineList enabled={Boolean(studentId)} />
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
