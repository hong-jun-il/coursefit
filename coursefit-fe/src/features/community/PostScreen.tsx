"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence } from "motion/react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useRef, useState } from "react";
import { SubHeader } from "@/components/layout/SubHeader";
import { Avatar, Notice, Spinner } from "@/components/ui";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { PopMenu, type PopItem } from "@/components/ui/PopMenu";
import { useRequireStudent } from "@/hooks/useRequireStudent";
import { errorMessage } from "@/lib/api";
import { queryKeys } from "@/lib/queryKeys";
import { toast, toastSoon } from "@/stores/toastStore";
import type { PostDetail, Reply, ReportTarget } from "@/types/community";
import { cn } from "@/utils/cn";
import { agoLabel, dateTimeLabel } from "@/utils/date";
import { communityApi } from "./api";
import { CommentIcon, HeartIcon, PopularBadge, TrackBadge, writerName } from "./components/parts";
import { Photos } from "./components/Photos";
import { ReportSheet } from "./components/ReportSheet";
import { removePostBody, useRemovePost } from "./useRemovePost";

/** 6b 글 상세와 댓글. */
export function PostScreen() {
  const studentId = useRequireStudent();
  const id = Number(useParams<{ id: string }>().id);
  const back = useSearchParams().get("from") === "mine" ? "/community/mine" : "/community";
  const { data, error } = useQuery({
    queryKey: queryKeys.communityPost(id),
    queryFn: () => communityApi.post(id),
    enabled: Boolean(studentId) && Number.isInteger(id),
  });
  if (error && !data) {
    return (
      <div className="flex flex-1 flex-col">
        <SubHeader title="커뮤니티" backHref={back} />
        <div className="px-5 pt-6">
          <Notice tone="danger">{errorMessage(error)}</Notice>
        </div>
      </div>
    );
  }
  if (!data) return <Spinner />;
  return <Post key={id} post={data} back={back} />;
}

/** 아래 입력칸으로 무엇을 하는 중인지. null이면 새 댓글을 쓴다. */
type Mode = { kind: "reply"; id: number; author: string } | { kind: "edit"; id: number } | null;

type Dialog =
  | { kind: "report"; target: ReportTarget }
  | { kind: "remove-post" }
  | { kind: "remove-comment"; id: number }
  | null;

function Post({ post, back }: { post: PostDetail; back: string }) {
  const router = useRouter();
  const client = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<Mode>(null);
  const [text, setText] = useState("");
  const [dialog, setDialog] = useState<Dialog>(null);
  const refresh = () => client.invalidateQueries({ queryKey: queryKeys.community });
  const fail = (e: unknown) => toast(errorMessage(e));

  const start = (next: Mode, value = "") => {
    setMode(next);
    setText(value);
    input.current?.focus();
  };

  const like = useMutation({
    mutationFn: (on: boolean) => communityApi.like(post.id, on),
    // 누르자마자 바꾸고, 실패하면 되돌린다
    onMutate: async (on) => {
      const key = queryKeys.communityPost(post.id);
      await client.cancelQueries({ queryKey: key });
      const before = client.getQueryData<PostDetail>(key);
      client.setQueryData<PostDetail>(key, (view) =>
        view ? { ...view, liked: on, likes: Math.max(0, view.likes + (on ? 1 : -1)) } : view,
      );
      return { before };
    },
    onError: (e, _on, context) => {
      if (context?.before) client.setQueryData(queryKeys.communityPost(post.id), context.before);
      fail(e);
    },
    onSettled: refresh,
  });
  const likeComment = useMutation({
    mutationFn: ({ id, on }: { id: number; on: boolean }) => communityApi.likeComment(id, on),
    onSuccess: refresh,
    onError: fail,
  });
  // 내가 익명으로 쓴 글에는 늘 익명으로 단다. 이 글 안에서는 고른 것을 계속 쓴다
  const anonymousOnly = post.mine && post.anonymous;
  const [anonymous, setAnonymous] = useState(anonymousOnly);
  const send = useMutation({
    mutationFn: (body: string) =>
      mode?.kind === "edit"
        ? communityApi.editComment(mode.id, body)
        : communityApi.comment(post.id, body, mode?.id ?? null, anonymous || anonymousOnly),
    onSuccess: () => {
      setMode(null);
      setText("");
      return refresh();
    },
    onError: fail,
  });
  const canSend = text.trim() !== "" && !send.isPending;
  const removeComment = useMutation({
    mutationFn: communityApi.removeComment,
    onSuccess: (_result, id) => {
      setDialog(null);
      if (mode?.id === id) start(null);
      return refresh();
    },
    onError: fail,
  });
  const removePost = useRemovePost(() => {
    setDialog(null);
    router.replace(back);
  });

  /**
   * 댓글 한 줄. parentId는 답글일 때 그 답글이 달린 댓글이다.
   * 답글은 한 단계까지라, 답글의 ⋯에서 "답글 달기"를 누르면 같은 댓글 아래에 그 사람에게 답글을 단다.
   */
  const row = (c: Reply, parentId: number | null) => {
    const reply = () =>
      start({ kind: "reply", id: parentId ?? c.id, author: writerName(c.nickname) });
    const replyItem: PopItem = { label: "답글 달기", onClick: reply };
    return (
      <CommentRow
        comment={c}
        small={parentId !== null}
        marked={mode?.kind === "edit" && mode.id === c.id}
        busy={likeComment.isPending}
        onLike={() =>
          // 내 댓글에는 좋아요를 누를 수 없다. 전에 눌러 둔 것을 끄는 것만 된다
          c.mine && !c.liked
            ? toast("내 댓글에는 좋아요를 누를 수 없어요.")
            : likeComment.mutate({ id: c.id, on: !c.liked })
        }
        onReply={parentId === null ? reply : undefined}
        menu={
          c.mine
            ? [
                replyItem,
                { label: "수정", onClick: () => start({ kind: "edit", id: c.id }, c.body) },
                {
                  label: "삭제",
                  danger: true,
                  onClick: () => setDialog({ kind: "remove-comment", id: c.id }),
                },
              ]
            : [
                replyItem,
                { label: "채팅하기", onClick: toastSoon },
                {
                  label: "신고하기",
                  danger: true,
                  onClick: () =>
                    setDialog({ kind: "report", target: { kind: "comment", id: c.id } }),
                },
              ]
        }
      />
    );
  };

  return (
    <div className="flex flex-1 flex-col">
      <SubHeader
        title={post.track.name}
        backHref={back}
        trailing={
          post.mine ? (
            <PopMenu
              label="글 메뉴"
              items={[
                { label: "수정", onClick: () => router.push(`/community/${post.id}/edit`) },
                {
                  label: "삭제",
                  danger: true,
                  onClick: () => setDialog({ kind: "remove-post" }),
                },
              ]}
            />
          ) : (
            <button
              type="button"
              onClick={() => setDialog({ kind: "report", target: { kind: "post", id: post.id } })}
              className="text-muted flex size-11 items-center justify-center text-[13.5px] font-semibold"
            >
              신고
            </button>
          )
        }
      />
      <article className="flex flex-col pt-2">
        <div className="flex flex-col gap-2.5 px-6">
          {/* 맨 위 글쓴이 줄: 썸네일, 닉네임과 학번, 쓴 날짜 (시안 6b) */}
          <div className="flex items-center gap-2.5">
            <Avatar size={40} src={post.avatar_url} />
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <div className="flex min-w-0 items-baseline gap-1.5">
                <span className="truncate text-[14.5px] font-bold">
                  {writerName(post.nickname)}
                </span>
                <span className="text-muted flex-none text-[12.5px]">{post.author}</span>
              </div>
              <span className="text-muted text-[12.5px]">{dateTimeLabel(post.created_at)}</span>
            </div>
          </div>
          <div className="flex items-center gap-1.5 pt-1">
            <TrackBadge track={post.track} />
            {post.popular && <PopularBadge />}
          </div>
          <h2 className="text-[21px] leading-[1.35] font-extrabold tracking-[-0.02em] break-words">
            {post.title}
          </h2>
          <p className="text-[15px] leading-[1.65] break-words whitespace-pre-wrap">{post.body}</p>
        </div>
        {post.photos.length > 0 && <Photos photos={post.photos} />}
        <div className="flex px-6 pt-3.5 pb-3.5">
          <button
            type="button"
            aria-pressed={post.liked}
            aria-label={`좋아요 ${post.likes}`}
            disabled={like.isPending}
            onClick={() =>
              post.mine && !post.liked
                ? toast("내 글에는 좋아요를 누를 수 없어요.")
                : like.mutate(!post.liked)
            }
            className={cn(
              "border-line flex min-h-10 items-center gap-[5px] rounded-full border px-3.5 text-[13.5px] font-bold transition-colors duration-200",
              post.liked && "border-danger-line bg-danger-soft text-danger",
            )}
          >
            <HeartIcon size={16} filled={post.liked} />
            {post.likes}
          </button>
        </div>
      </article>

      <section aria-label="댓글" className="border-surface flex flex-col border-t-8 pt-4 pb-1">
        <h3 className="flex items-center gap-1.5 px-6 pb-1.5 text-[15px] font-extrabold">
          <CommentIcon size={16} />
          댓글 {post.comments}
        </h3>
        {post.thread.map((c, i) => (
          <div
            key={c.id}
            className={cn(
              "flex flex-col gap-3 px-6 py-3 transition-colors duration-200",
              i > 0 && "border-surface-2 border-t",
              mode?.kind === "reply" && mode.id === c.id && "bg-primary-faint",
            )}
          >
            {c.deleted ? (
              <div className="flex items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className="border-line-strong size-8 flex-none rounded-full border-[1.5px] border-dashed"
                />
                <span className="text-hint text-sm">삭제된 댓글이에요</span>
              </div>
            ) : (
              row(c, null)
            )}
            {c.replies.length > 0 && (
              <div className="border-line-thread ml-[15px] flex flex-col gap-3 border-l-2 pl-4">
                {c.replies.map((r) => (
                  <div key={r.id}>{row(r, c.id)}</div>
                ))}
              </div>
            )}
          </div>
        ))}
      </section>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (canSend) send.mutate(text.trim());
        }}
        className="border-surface-2 sticky bottom-[84px] z-[5] mt-auto flex flex-col border-t bg-white"
      >
        {mode && (
          <div className="bg-primary-faint flex min-h-9 items-center pr-3 pl-5 text-[13px]">
            <span className="text-muted">
              {mode.kind === "reply" ? (
                <>
                  <b className="text-primary-strong">{mode.author}</b> 님에게 답글 남기는 중
                </>
              ) : (
                <b className="text-primary-strong">댓글 수정 중</b>
              )}
            </span>
            <button
              type="button"
              onClick={() => start(null)}
              aria-label="그만두기"
              className="text-muted ml-auto flex size-8 items-center justify-center text-[15px]"
            >
              ✕
            </button>
          </div>
        )}
        <div className="flex items-center gap-2 px-4 py-2.5">
          {mode?.kind !== "edit" && (
            <AnonymousCheck
              on={anonymous || anonymousOnly}
              onClick={() =>
                anonymousOnly
                  ? toast("내 익명 글에는 익명으로만 댓글을 달 수 있어요.")
                  : setAnonymous((on) => !on)
              }
            />
          )}
          <input
            ref={input}
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={1000}
            aria-label="댓글"
            placeholder={mode?.kind === "reply" ? "답글을 남겨보세요" : "댓글을 남겨보세요"}
            // 16px보다 작으면 아이폰이 화면을 확대하지만, 시안의 크기를 따른다
            className="bg-surface placeholder:text-muted h-12 min-w-0 flex-1 rounded-full px-4 text-[14.5px] outline-none"
          />
          <button
            type="submit"
            disabled={!canSend}
            className="bg-primary disabled:bg-line-strong h-12 flex-none rounded-full px-[18px] text-[14.5px] font-bold text-white transition-colors duration-200"
          >
            {mode?.kind === "edit" ? "수정" : "등록"}
          </button>
        </div>
      </form>

      <AnimatePresence>
        {dialog?.kind === "report" && (
          <ReportSheet key="report" target={dialog.target} onClose={() => setDialog(null)} />
        )}
        {dialog?.kind === "remove-post" && (
          <ConfirmDialog
            key="remove-post"
            title="이 글을 삭제할까요?"
            body={removePostBody(post.comments)}
            confirmLabel="삭제"
            pending={removePost.isPending}
            onConfirm={() => removePost.mutate(post.id)}
            onClose={() => setDialog(null)}
          />
        )}
        {dialog?.kind === "remove-comment" && (
          <ConfirmDialog
            key="remove-comment"
            title="댓글을 지울까요?"
            body="지운 댓글은 되돌릴 수 없어요."
            confirmLabel="삭제"
            pending={removeComment.isPending}
            onConfirm={() => removeComment.mutate(dialog.id)}
            onClose={() => setDialog(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

function CommentRow({
  comment,
  small,
  marked,
  busy,
  menu,
  onLike,
  onReply,
}: {
  comment: Reply;
  /** 답글이면 조금 작게 그린다 */
  small: boolean;
  /** 고치는 중인 댓글 */
  marked: boolean;
  busy: boolean;
  menu: PopItem[];
  onLike: () => void;
  onReply?: () => void;
}) {
  const name = writerName(comment.nickname);
  return (
    <div
      className={cn(
        "flex gap-2.5 transition-colors duration-200",
        marked && "bg-primary-soft -m-2 rounded-xl p-2",
      )}
    >
      <Avatar size={small ? 26 : 32} src={comment.avatar_url} />
      <div className="flex min-w-0 flex-1 flex-col gap-[3px]">
        <div className="flex items-center gap-1.5">
          <span className="truncate text-[13px] font-bold">{name}</span>
          <span className="text-muted flex-none text-xs">{comment.author}</span>
          {comment.by_writer && (
            <span className="bg-primary-soft text-primary-strong rounded-[5px] px-[5px] py-px text-[11px] font-bold">
              글쓴이
            </span>
          )}
          <span className="text-muted text-xs">· {agoLabel(comment.created_at)}</span>
          {/* 줄이 높아지지 않게 버튼을 위아래로 넘치게 둔다 */}
          <div className="-my-3 -mr-2.5 ml-auto">
            <PopMenu label={`${name} 댓글 메뉴`} items={menu} />
          </div>
        </div>
        <p className="text-sm leading-[1.55] break-words whitespace-pre-wrap">{comment.body}</p>
        <div className="text-muted flex items-center gap-3.5 pt-0.5 text-[12.5px]">
          {onReply && (
            <button type="button" onClick={onReply} className="min-h-7 font-bold">
              답글 달기
            </button>
          )}
          <button
            type="button"
            aria-pressed={comment.liked}
            aria-label={`좋아요 ${comment.likes}`}
            disabled={busy}
            onClick={onLike}
            className={cn(
              "flex min-h-7 items-center gap-1 font-semibold",
              comment.liked && "text-danger",
            )}
          >
            <HeartIcon size={13} filled={comment.liked} />
            {comment.likes}
          </button>
        </div>
      </div>
    </div>
  );
}

/** 댓글 입력칸 옆의 "익명". 켜고 달면 닉네임과 프로필 사진 대신 "익명"과 상상부기가 보인다. */
function AnonymousCheck({ on, onClick }: { on: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={on}
      onClick={onClick}
      className={cn(
        "flex h-12 flex-none items-center gap-1 pr-1 text-[13.5px] font-bold transition-colors duration-200",
        on ? "text-primary-strong" : "text-muted",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "flex size-[18px] items-center justify-center rounded-[5px] border-2 transition-colors duration-200",
          on ? "border-primary bg-primary" : "border-line-strong bg-white",
        )}
      >
        {on && (
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path
              d="M5 12.5l4.5 4.5L19 7.5"
              stroke="#fff"
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        )}
      </span>
      익명
    </button>
  );
}
