"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Spinner, Tabs } from "@/components/ui";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { BookmarkIcon } from "@/components/ui/icons";
import { LoadError } from "@/components/ui/LoadError";
import { PopMenu } from "@/components/ui/PopMenu";
import { useSlide } from "@/hooks/useSlide";
import { errorMessage } from "@/lib/api";
import { queryKeys } from "@/lib/queryKeys";
import { toast } from "@/stores/toastStore";
import type { MineTab, MineView, PostCard } from "@/types/community";
import { cn } from "@/utils/cn";
import { agoLabel } from "@/utils/date";
import { shortUnitName } from "@/utils/korean";
import { communityApi } from "../api";
import { removePostBody, useRemovePost } from "../useRemovePost";
import { Counts, TrackBadge, writerName } from "./parts";

const TABS: { id: MineTab; label: string; empty: string }[] = [
  { id: "written", label: "내가 쓴 글", empty: "아직 쓴 글이 없어요" },
  { id: "commented", label: "댓글 단 글", empty: "아직 댓글 단 글이 없어요" },
  { id: "liked", label: "좋아요한 글", empty: "아직 좋아요한 글이 없어요" },
  { id: "bookmarked", label: "북마크", empty: "아직 북마크한 글이 없어요" },
];

/** 북마크 탭에서 글을 뺀다. 누르자마자 목록에서 빼고, 실패하면 되돌린다. */
function useUnbookmark() {
  const client = useQueryClient();
  const key = queryKeys.communityMine("bookmarked");
  const refresh = () => client.invalidateQueries({ queryKey: queryKeys.community });
  const restore = useMutation({
    mutationFn: (id: number) => communityApi.bookmark(id, true),
    onError: (e) => toast(errorMessage(e)),
    onSettled: refresh,
  });
  return useMutation({
    mutationFn: (id: number) => communityApi.bookmark(id, false),
    onMutate: async (id) => {
      await client.cancelQueries({ queryKey: key });
      const before = client.getQueryData<MineView>(key);
      client.setQueryData<MineView>(key, (view) =>
        view ? { items: view.items.filter((post) => post.id !== id) } : view,
      );
      return { before };
    },
    onSuccess: (_result, id) =>
      toast("북마크에서 뺐어요", { label: "되돌리기", onClick: () => restore.mutate(id) }),
    onError: (e, _id, context) => {
      if (context?.before) client.setQueryData(key, context.before);
      toast(errorMessage(e));
    },
    onSettled: refresh,
  });
}

/**
 * 내가 쓴 글, 댓글 단 글, 좋아요한 글, 북마크한 글을 탭으로 나눠 보는 목록 (시안 6e).
 * 데스크톱의 MY(wide)에서는 카드 안에 밑줄 탭과 넓은 줄로 나온다 (시안 8h).
 */
export function MineList({ wide = false, enabled = true }: { wide?: boolean; enabled?: boolean }) {
  const slide = useSlide();
  const router = useRouter();
  const [tab, setTab] = useState<MineTab>("written");
  const [removing, setRemoving] = useState<PostCard | null>(null);
  const { data, error } = useQuery({
    queryKey: queryKeys.communityMine(tab),
    queryFn: () => communityApi.mine(tab),
    enabled,
    // 남이 새 댓글을 달았을 수 있으니 들어올 때마다 다시 받는다
    staleTime: 0,
  });
  const remove = useRemovePost(() => setRemoving(null));
  const unbookmark = useUnbookmark();
  // 줄 오른쪽의 단추: 북마크 탭에서는 북마크 빼기, 다른 탭에서는 내 글의 메뉴
  const action = (post: MineView["items"][number]) =>
    tab === "bookmarked" ? (
      <button
        type="button"
        aria-label={`${post.title} 북마크 빼기`}
        onClick={() => unbookmark.mutate(post.id)}
        className="text-primary hover:bg-surface flex size-10 flex-none items-center justify-center rounded-[10px] transition-colors duration-200"
      >
        <BookmarkIcon size={20} filled />
      </button>
    ) : post.mine ? (
      <PopMenu
        label={`${post.title} 메뉴`}
        items={[
          { label: "수정", onClick: () => router.push(`/community/${post.id}/edit`) },
          { label: "삭제", danger: true, onClick: () => setRemoving(post) },
        ]}
      />
    ) : null;
  // 북마크한 글은 누가 썼는지도 보여준다
  const when = (post: PostCard) =>
    tab === "bookmarked"
      ? `${writerName(post.nickname)} · ${agoLabel(post.created_at)}`
      : agoLabel(post.created_at);
  return (
    <>
      {wide ? (
        <div
          role="tablist"
          aria-label="내 글 보기"
          className="border-line mt-3 flex gap-6 border-b"
        >
          {TABS.map((option) => (
            <button
              key={option.id}
              type="button"
              role="tab"
              aria-selected={option.id === tab}
              onClick={() => setTab(option.id)}
              className={cn(
                "relative flex h-[46px] items-center text-[15px] font-bold transition-colors duration-200",
                option.id === tab ? "text-ink" : "text-muted",
              )}
            >
              {option.label}
              {option.id === tab && (
                <span
                  ref={slide}
                  aria-hidden="true"
                  className="bg-ink absolute inset-x-0 -bottom-px h-0.5"
                />
              )}
            </button>
          ))}
        </div>
      ) : (
        <div className="px-4 pt-1.5">
          <Tabs tabs={TABS} value={tab} onChange={setTab} label="내 글 보기" />
        </div>
      )}
      {error && !data && (
        <div className="px-5 pt-5">
          <LoadError error={error} />
        </div>
      )}
      {!data && !error && (
        // 데스크톱의 MY에서는 카드의 정해 둔 높이 안에서 기다린다. 넘치면 받은 뒤에 카드가 줄면서 아래 카드가 튄다
        <div className={cn("flex flex-1 flex-col", wide && "*:py-0")}>
          <Spinner />
        </div>
      )}
      {data?.items.length === 0 && (
        <p
          className={cn(
            "flex flex-1 items-center justify-center px-8 text-[19px] font-extrabold tracking-[-0.02em]",
            wide ? "py-20" : "pt-10 pb-[120px]",
          )}
        >
          {TABS.find((t) => t.id === tab)?.empty}
        </p>
      )}
      <ul className={cn("flex flex-col", !wide && "px-5 pt-1 pb-4")}>
        {data?.items.map((post, i) =>
          wide ? (
            <li
              key={post.id}
              className={cn("flex items-center gap-[18px]", i > 0 && "border-surface-2 border-t")}
            >
              <Link
                href={`/community/${post.id}?from=mine`}
                className="hover:bg-surface/70 -mx-2.5 flex min-w-0 flex-1 items-center gap-[18px] rounded-xl px-2.5 py-[15px] transition-[opacity,background-color] duration-200 active:opacity-60"
              >
                <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <span className="flex items-center gap-2">
                    <TrackBadge track={post.track} />
                    {post.new && (
                      <span className="bg-primary flex-none rounded-md px-1.5 py-0.5 text-[11.5px] font-bold text-white">
                        새 댓글
                      </span>
                    )}
                    <span className="text-muted text-[13px] font-medium">{when(post)}</span>
                  </span>
                  <span className="truncate text-[16.5px] font-bold tracking-[-0.02em]">
                    {post.title}
                  </span>
                </span>
                <span className="text-hint flex flex-none gap-3.5 text-[13px] font-semibold">
                  <Counts comments={post.comments} likes={post.likes} />
                </span>
              </Link>
              {action(post)}
            </li>
          ) : (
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
                  <span>{when(post)}</span>
                  <Counts comments={post.comments} likes={post.likes} />
                </span>
              </Link>
              {action(post)}
            </li>
          ),
        )}
      </ul>
      <AnimatePresence>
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
    </>
  );
}
