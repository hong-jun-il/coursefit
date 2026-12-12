"use client";

import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { AnimatePresence } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Chevron, Notice, Spinner } from "@/components/ui";
import { BottomSheet, SheetTitle } from "@/components/ui/BottomSheet";
import { useRequireStudent } from "@/hooks/useRequireStudent";
import { errorMessage } from "@/lib/api";
import { queryKeys } from "@/lib/queryKeys";
import type { PostCard, TrackName, TracksView } from "@/types/community";
import { cn } from "@/utils/cn";
import { agoLabel } from "@/utils/date";
import { shortUnitName } from "@/utils/korean";
import { communityApi } from "./api";
import { Counts, HeartIcon, PopularBadge, TrackBadge, writerName } from "./components/parts";
import { NoTrackDialog } from "./components/NoTrackDialog";

/** 6a 커뮤니티: 내 트랙의 글 목록. */
export function CommunityScreen() {
  const studentId = useRequireStudent();
  const { data, error } = useQuery({
    queryKey: queryKeys.communityTracks,
    queryFn: communityApi.tracks,
    enabled: Boolean(studentId),
  });
  if (error && !data) {
    return (
      <div className="px-6 pt-16">
        <Notice tone="danger">{errorMessage(error)}</Notice>
      </div>
    );
  }
  if (!data) return <Spinner />;
  // 다른 학생이 로그인하면 고른 탭을 처음으로 되돌린다
  return <Board key={studentId} tracks={data} />;
}

function Board({ tracks }: { tracks: TracksView }) {
  const router = useRouter();
  const [track, setTrack] = useState<TrackName | null>(null);
  const [open, setOpen] = useState<"tracks" | "no-track" | null>(null);
  const feed = useInfiniteQuery({
    queryKey: queryKeys.communityFeed(track?.id ?? null),
    queryFn: ({ pageParam }) => communityApi.feed(track?.id ?? null, pageParam),
    initialPageParam: null as number | null,
    getNextPageParam: (last) => last.next,
  });
  const popular = feed.data?.pages[0].popular ?? [];
  const items = feed.data?.pages.flatMap((page) => page.items) ?? [];
  const other = track && !tracks.mine.some((t) => t.id === track.id) ? track : null;

  return (
    <div className="bg-surface flex flex-1 flex-col">
      <div className="border-surface-2 flex flex-col gap-1 border-b bg-white px-5 pt-1.5 sm:rounded-t-[20px]">
        <div className="flex min-h-12 items-center justify-between gap-2.5">
          <h1 className="text-2xl font-extrabold tracking-[-0.03em]">커뮤니티</h1>
          <Link
            href="/community/mine"
            className="bg-surface flex h-10 flex-none items-center gap-1.5 rounded-xl px-3 text-[13.5px] font-bold transition-opacity duration-150 active:opacity-70"
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M6 3.5h9l3.5 3.5v13.5H6z" />
              <path d="M9 11h6M9 15h4" />
            </svg>
            내 글
          </Link>
        </div>
        <div className="flex gap-5 overflow-x-auto" role="group" aria-label="볼 트랙">
          <FeedTab label="전체" on={track === null} onClick={() => setTrack(null)} />
          {tracks.mine.map((t) => (
            <FeedTab
              key={t.id}
              label={shortUnitName(t.name)}
              on={track?.id === t.id}
              onClick={() => setTrack(t)}
            />
          ))}
          <FeedTab
            label={other ? shortUnitName(other.name) : "다른 트랙"}
            on={other !== null}
            more
            onClick={() => setOpen("tracks")}
          />
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-2.5 px-4 pt-2.5">
        {feed.error && !feed.data && <Notice tone="danger">{errorMessage(feed.error)}</Notice>}
        {feed.isPending && <Spinner />}
        {popular.length > 0 && (
          <section
            aria-label="인기글"
            className="border-danger-line flex flex-col rounded-[20px] border-[1.5px] bg-white px-[16.5px] pt-[10.5px] pb-[4.5px]"
          >
            <div className="flex pb-1">
              <PopularBadge />
            </div>
            {popular.map((post, i) => (
              <Link
                key={post.id}
                href={`/community/${post.id}`}
                className={cn(
                  "flex min-h-12 items-center gap-2.5 transition-opacity duration-150 active:opacity-60",
                  i > 0 && "border-danger-line-soft border-t",
                )}
              >
                <span className="text-danger w-4 flex-none text-center text-sm font-extrabold">
                  {i + 1}
                </span>
                <TrackBadge track={post.track} />
                <span className="min-w-0 flex-1 truncate text-[14.5px] font-bold">
                  {post.title}
                </span>
                <span className="text-muted flex flex-none items-center gap-[3px] text-xs">
                  <HeartIcon size={13} />
                  <span className="sr-only">좋아요</span>
                  {post.likes}
                </span>
              </Link>
            ))}
          </section>
        )}
        {items.length > 0 && (
          <ul className="flex flex-col rounded-[20px] bg-white px-[18px] py-0.5">
            {items.map((post, i) => (
              <li key={post.id} className={cn(i > 0 && "border-surface-2 border-t")}>
                <FeedRow post={post} />
              </li>
            ))}
          </ul>
        )}
        {feed.data && items.length === 0 && (
          <div className="flex flex-1 flex-col items-center justify-center gap-1.5 px-4 pt-10 pb-[120px] text-center">
            <p className="text-[19px] font-extrabold tracking-[-0.02em]">아직 글이 없어요</p>
            {/* 글을 쓸 수 없는 트랙에서는 쓰라고 권하지 않는다 */}
            {tracks.mine.length > 0 && !other && (
              <p className="text-muted text-sm leading-[1.5]">
                {track ? `${track.name}의 첫 글을 남겨보세요.` : "첫 글을 남겨보세요."}
              </p>
            )}
          </div>
        )}
        {feed.hasNextPage && (
          <button
            type="button"
            onClick={() => feed.fetchNextPage()}
            disabled={feed.isFetchingNextPage}
            className="text-muted min-h-12 rounded-2xl bg-white text-sm font-bold transition-opacity duration-150 active:opacity-70"
          >
            더 보기
          </button>
        )}
      </div>

      <div className="pointer-events-none sticky bottom-[84px] z-[5] mt-auto flex justify-end px-4 py-3">
        <button
          type="button"
          onClick={() =>
            tracks.mine.length > 0 ? router.push("/community/new") : setOpen("no-track")
          }
          className="bg-primary pointer-events-auto flex h-12 items-center rounded-full px-5 text-[15px] font-bold text-white shadow-[0_6px_16px_rgba(3,46,110,0.22)] transition-[scale] duration-200 active:scale-[0.97]"
        >
          + 글쓰기
        </button>
      </div>

      <AnimatePresence>
        {open === "tracks" && (
          <BottomSheet
            key="tracks"
            label="다른 트랙"
            onClose={() => setOpen(null)}
            className="flex max-h-[75dvh] flex-col gap-2 px-5 pt-2.5 pb-[30px]"
          >
            <SheetTitle>다른 트랙</SheetTitle>
            <TrackList
              tracks={tracks}
              selected={track?.id ?? null}
              onPick={(t) => {
                setTrack(t);
                setOpen(null);
              }}
            />
          </BottomSheet>
        )}
        {open === "no-track" && (
          <NoTrackDialog
            key="no-track"
            onClose={() => setOpen(null)}
            onBrowse={() => {
              setOpen(null);
              router.push("/roadmap");
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

function FeedTab({
  label,
  on,
  more = false,
  onClick,
}: {
  label: string;
  on: boolean;
  /** 누르면 고를 목록이 뜬다 */
  more?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-haspopup={more ? "dialog" : undefined}
      onClick={onClick}
      className={cn(
        "flex h-[46px] flex-none items-center gap-[3px] border-b-[2.5px] text-[15px] whitespace-nowrap transition-colors duration-200",
        on ? "border-ink font-extrabold" : "text-muted border-transparent font-semibold",
      )}
    >
      {label}
      {more && <Chevron />}
    </button>
  );
}

function FeedRow({ post }: { post: PostCard }) {
  return (
    <Link
      href={`/community/${post.id}`}
      className="flex flex-col gap-1.5 py-3.5 transition-opacity duration-150 active:opacity-60"
    >
      <span className="flex items-center gap-1.5">
        <TrackBadge track={post.track} />
        <span className="min-w-0 flex-1 truncate text-[15.5px] font-bold">{post.title}</span>
      </span>
      <span className="text-muted truncate text-[13.5px] leading-[1.45]">{post.excerpt}</span>
      <span className="text-muted flex items-center gap-2 text-[12.5px]">
        <span>
          {writerName(post.nickname)} · {post.author} · {agoLabel(post.created_at)}
        </span>
        <Counts comments={post.comments} likes={post.likes} />
      </span>
    </Link>
  );
}

function TrackList({
  tracks,
  selected,
  onPick,
}: {
  tracks: TracksView;
  selected: string | null;
  onPick: (track: TrackName) => void;
}) {
  const colleges = [...new Set(tracks.others.map((t) => t.college))];
  return (
    <div className="-mx-5 flex min-h-0 flex-col gap-3 overflow-y-auto px-5">
      {colleges.map((college) => (
        <div key={college} className="flex flex-col">
          <h3 className="text-muted py-1.5 text-[13px] font-bold">{college}</h3>
          {tracks.others
            .filter((t) => t.college === college)
            .map((t) => (
              <button
                key={t.id}
                type="button"
                aria-pressed={t.id === selected}
                onClick={() => onPick(t)}
                className={cn(
                  "border-surface-2 min-h-12 border-b text-left text-[15px] font-semibold transition-opacity duration-150 active:opacity-60",
                  t.id === selected && "text-primary-strong font-bold",
                )}
              >
                {t.name}
              </button>
            ))}
        </div>
      ))}
    </div>
  );
}
