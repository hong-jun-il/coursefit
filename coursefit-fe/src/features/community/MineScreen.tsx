"use client";

import { useQuery } from "@tanstack/react-query";
import { AnimatePresence } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { SubHeader } from "@/components/layout/SubHeader";
import { Notice, Spinner, Tabs } from "@/components/ui";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { PopMenu } from "@/components/ui/PopMenu";
import { useRequireStudent } from "@/hooks/useRequireStudent";
import { errorMessage } from "@/lib/api";
import { queryKeys } from "@/lib/queryKeys";
import type { MineTab, PostCard } from "@/types/community";
import { cn } from "@/utils/cn";
import { agoLabel } from "@/utils/date";
import { shortUnitName } from "@/utils/korean";
import { communityApi } from "./api";
import { NicknameSheet, useCommunityMe } from "./components/Nickname";
import { AvatarButton, ProfilePhotoSheet } from "./components/ProfilePhoto";
import { Counts } from "./components/parts";
import { removePostBody, useRemovePost } from "./useRemovePost";

const TABS: { id: MineTab; label: string; empty: string }[] = [
  { id: "written", label: "내가 쓴 글", empty: "아직 쓴 글이 없어요" },
  { id: "commented", label: "댓글 단 글", empty: "아직 댓글 단 글이 없어요" },
  { id: "liked", label: "좋아요한 글", empty: "아직 좋아요한 글이 없어요" },
];

/** 6e 내 글. */
export function MineScreen() {
  const studentId = useRequireStudent();
  const router = useRouter();
  const [tab, setTab] = useState<MineTab>("written");
  const [removing, setRemoving] = useState<PostCard | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [picking, setPicking] = useState(false);
  const me = useCommunityMe();
  const { data, error } = useQuery({
    queryKey: queryKeys.communityMine(tab),
    queryFn: () => communityApi.mine(tab),
    enabled: Boolean(studentId),
    // 남이 새 댓글을 달았을 수 있으니 들어올 때마다 다시 받는다
    staleTime: 0,
  });
  const remove = useRemovePost(() => setRemoving(null));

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
            className="flex min-h-10 flex-none items-center rounded-xl bg-white px-3 text-[13.5px] font-bold shadow-[inset_0_0_0_1px_var(--color-line-thread)] transition-opacity duration-150 active:opacity-60"
          >
            닉네임 바꾸기
          </button>
        </div>
      )}
      <div className="px-4 pt-1.5">
        <Tabs tabs={TABS} value={tab} onChange={setTab} label="내 글 보기" />
      </div>
      {error && !data && (
        <div className="px-5 pt-5">
          <Notice tone="danger">{errorMessage(error)}</Notice>
        </div>
      )}
      {!data && !error && <Spinner />}
      {data?.items.length === 0 && (
        <p className="flex flex-1 items-center justify-center px-8 pt-10 pb-[120px] text-[19px] font-extrabold tracking-[-0.02em]">
          {TABS.find((t) => t.id === tab)?.empty}
        </p>
      )}
      <ul className="flex flex-col px-5 pt-1 pb-4">
        {data?.items.map((post, i) => (
          <li
            key={post.id}
            className={cn("flex items-center gap-3", i > 0 && "border-surface-2 border-t")}
          >
            <Link
              href={`/community/${post.id}?from=mine`}
              className="flex min-w-0 flex-1 flex-col gap-1.5 py-3.5 transition-opacity duration-150 active:opacity-60"
            >
              <span className="text-muted flex items-center gap-1.5 text-[12.5px]">
                {shortUnitName(post.track.name)}
                {post.new && (
                  <span className="bg-primary rounded-[5px] px-[5px] py-px text-[11px] font-bold text-white">
                    새 댓글
                  </span>
                )}
              </span>
              <span className="truncate text-[15.5px] font-bold">{post.title}</span>
              <span className="text-muted flex items-center gap-2 text-[12.5px]">
                <span>{agoLabel(post.created_at)}</span>
                <Counts comments={post.comments} likes={post.likes} />
              </span>
            </Link>
            {post.mine && (
              <PopMenu
                label={`${post.title} 메뉴`}
                items={[
                  { label: "수정", onClick: () => router.push(`/community/${post.id}/edit`) },
                  { label: "삭제", danger: true, onClick: () => setRemoving(post) },
                ]}
              />
            )}
          </li>
        ))}
      </ul>
      <AnimatePresence>
        {renaming && me.data && (
          <NicknameSheet key="nickname" me={me.data} onClose={() => setRenaming(false)} />
        )}
        {picking && me.data && (
          <ProfilePhotoSheet key="photo" me={me.data} onClose={() => setPicking(false)} />
        )}
        {removing && (
          <ConfirmDialog
            key="remove"
            title="이 글을 삭제할까요?"
            body={removePostBody(removing.comments)}
            confirmLabel="삭제"
            pending={remove.isPending}
            onConfirm={() => remove.mutate(removing.id)}
            onClose={() => setRemoving(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
