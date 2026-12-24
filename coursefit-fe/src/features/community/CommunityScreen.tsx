"use client";

import { keepPreviousData, useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { AnimatePresence } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type RefCallback } from "react";
import { Chevron, Spinner } from "@/components/ui";
import { BottomSheet, SheetTitle } from "@/components/ui/BottomSheet";
import { LoadError } from "@/components/ui/LoadError";
import { useRequireStudent } from "@/hooks/useRequireStudent";
import { useSlide } from "@/hooks/useSlide";
import { queryKeys } from "@/lib/queryKeys";
import type { PostCard, TrackName, TracksView } from "@/types/community";
import { cn } from "@/utils/cn";
import { agoLabel } from "@/utils/date";
import { shortUnitName } from "@/utils/korean";
import { communityApi } from "./api";
import { CommunityAside } from "./components/CommunityAside";
import { NoTrackDialog } from "./components/NoTrackDialog";
import { Counts, HeartIcon, PopularBadge, TrackBadge, writerName } from "./components/parts";

/** 6a 커뮤니티: 내 트랙의 글 목록. */
export function CommunityScreen() {
  const studentId = useRequireStudent();
  // 다른 학생이 로그인하면 고른 탭을 처음으로 되돌린다
  return <Board key={studentId} signedIn={Boolean(studentId)} />;
}

function Board({ signedIn }: { signedIn: boolean }) {
  const router = useRouter();
  const { data: tracks, error } = useQuery({
    queryKey: queryKeys.communityTracks,
    queryFn: communityApi.tracks,
    enabled: signedIn,
  });
  const [track, setTrack] = useState<TrackName | null>(null);
  const slide = useSlide();
  const [open, setOpen] = useState<"tracks" | "no-track" | null>(null);
  // 글은 트랙을 기다리지 않고 함께 받는다. 차례로 받으면 기다리는 그림이 자리를 옮기며 두 번 나온다
  const feed = useInfiniteQuery({
    enabled: signedIn,
    queryKey: queryKeys.communityFeed(track?.id ?? null),
    queryFn: ({ pageParam }) => communityApi.feed(track?.id ?? null, pageParam),
    initialPageParam: null as number | null,
    getNextPageParam: (last) => last.next,
    // 탭을 바꾸면 새 글을 받는 동안 앞의 목록을 흐리게 남겨 둔다
    placeholderData: keepPreviousData,
  });
  if (error && !tracks) {
    return (
      <div className="px-6 pt-16">
        <LoadError error={error} />
      </div>
    );
  }
  if (!tracks) return <Spinner />;
  const write = () =>
    tracks.mine.length > 0 ? router.push("/community/new") : setOpen("no-track");
  const popular = feed.data?.pages[0].popular ?? [];
  const items = feed.data?.pages.flatMap((page) => page.items) ?? [];
  const other = track && !tracks.mine.some((t) => t.id === track.id) ? track : null;

  return (
    <div
      data-wide
      className="bg-surface flex flex-1 flex-col lg:gap-[18px] lg:bg-transparent lg:px-7 lg:pt-6 lg:pb-7"
    >
      {/* 데스크톱에서는 제목 옆에 탭이 오고, 내 글과 글쓰기는 오른쪽 칸으로 간다 (시안 8g) */}
      <div className="border-surface-2 flex flex-col gap-1 border-b bg-white px-5 pt-1.5 sm:rounded-t-[20px] lg:min-h-[42px] lg:flex-row lg:items-center lg:gap-[18px] lg:rounded-none lg:border-0 lg:bg-transparent lg:p-0">
        <div className="flex min-h-12 items-center justify-between gap-2.5 lg:min-h-0">
          <h1 className="text-2xl font-extrabold tracking-[-0.03em] lg:text-[26px]">커뮤니티</h1>
          <Link
            href="/community/mine"
            className="bg-surface press flex h-10 flex-none items-center gap-1.5 rounded-xl px-3 text-[13.5px] font-bold lg:hidden"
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
        <div
          className="isolate flex gap-5 overflow-x-auto lg:gap-0 lg:rounded-xl lg:bg-white lg:p-1"
          role="group"
          aria-label="볼 트랙"
        >
          <FeedTab label="전체" on={track === null} slide={slide} onClick={() => setTrack(null)} />
          {tracks.mine.map((t) => (
            <FeedTab
              key={t.id}
              label={shortUnitName(t.name)}
              on={track?.id === t.id}
              slide={slide}
              onClick={() => setTrack(t)}
            />
          ))}
          <FeedTab
            label={other ? shortUnitName(other.name) : "다른 트랙"}
            on={other !== null}
            slide={slide}
            more
            onClick={() => setOpen("tracks")}
          />
        </div>
      </div>

      <div className="flex flex-1 flex-col lg:grid lg:flex-none lg:grid-cols-[minmax(0,1fr)_328px] lg:items-start lg:gap-4">
        <div
          className={cn(
            "flex flex-1 flex-col gap-2.5 px-4 pt-2.5 transition-opacity duration-200 lg:min-w-0 lg:flex-none lg:gap-4 lg:p-0",
            feed.isPlaceholderData && "opacity-50",
          )}
        >
          {feed.error && !feed.data && <LoadError error={feed.error} />}
          {feed.isPending && <Spinner />}
          {popular.length > 0 && (
            <section
              aria-label="인기글"
              className="border-danger-line flex flex-col rounded-[20px] border-[1.5px] bg-white px-[16.5px] pt-[10.5px] pb-[4.5px] lg:hidden"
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
            <ul className="flex flex-col rounded-[20px] bg-white px-[18px] py-0.5 lg:px-3.5 lg:py-1">
              {items.map((post, i) => (
                <li key={post.id} className={cn(i > 0 && "border-surface-2 border-t")}>
                  <FeedRow post={post} />
                </li>
              ))}
            </ul>
          )}
          {feed.data && items.length === 0 && (
            <div className="flex flex-1 flex-col items-center justify-center gap-1.5 px-4 pt-10 pb-[120px] text-center lg:rounded-[20px] lg:bg-white lg:py-[120px]">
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
              className="text-muted press min-h-12 rounded-2xl bg-white text-sm font-bold"
            >
              더 보기
            </button>
          )}
        </div>

        <CommunityAside popular={popular} onWrite={write} />
      </div>
      <div className="pointer-events-none sticky bottom-[84px] z-[5] mt-auto flex justify-end px-4 py-3 lg:hidden">
        <button
          type="button"
          onClick={write}
          className="bg-primary press pointer-events-auto flex h-12 items-center rounded-full px-5 text-[15px] font-bold text-white shadow-[0_6px_16px_rgba(3,46,110,0.22)]"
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
            // 트랙이 많아 데스크톱에서는 넓게 띄우고 두 줄로 놓는다
            large
            className="flex max-h-[75dvh] flex-col gap-2 px-5 pt-2.5 pb-[30px] lg:px-7 lg:pb-7"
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
  slide,
  more = false,
  onClick,
}: {
  label: string;
  on: boolean;
  /** 고른 탭의 밑줄에 다는 ref (useSlide). 탭들이 함께 쓴다 */
  slide: RefCallback<HTMLElement>;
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
        "relative flex h-[46px] flex-none items-center text-[15px] whitespace-nowrap transition-colors duration-200 lg:h-[34px] lg:px-4 lg:text-sm lg:font-bold",
        on ? "font-extrabold lg:text-white" : "text-muted font-semibold",
      )}
    >
      {/* 고른 탭의 밑줄(데스크톱에서는 바탕)이 옆 탭으로 미끄러진다 */}
      {on && (
        <span
          ref={slide}
          aria-hidden="true"
          className="bg-ink absolute inset-x-0 bottom-0 -z-1 h-[2.5px] lg:inset-0 lg:h-auto lg:rounded-[9px]"
        />
      )}
      <span className="flex items-center gap-[3px]">
        {label}
        {more && <Chevron />}
      </span>
    </button>
  );
}

function FeedRow({ post }: { post: PostCard }) {
  const meta = `${writerName(post.nickname)} · ${post.author} · ${agoLabel(post.created_at)}`;
  // 데스크톱에서는 글쓴이가 위, 제목이 크게, 숫자가 오른쪽에 온다 (시안 8g)
  return (
    <Link
      href={`/community/${post.id}`}
      className="lg:hover:bg-surface/70 flex items-center gap-3 py-3.5 transition-[opacity,background-color] duration-200 active:opacity-60 lg:gap-5 lg:rounded-xl lg:py-[17px] lg:pr-[18px] lg:pl-3"
    >
      <span className="flex min-w-0 flex-1 flex-col gap-1.5 lg:hidden">
        <span className="flex items-center gap-1.5">
          <TrackBadge track={post.track} />
          <span className="min-w-0 flex-1 truncate text-[15.5px] font-bold">{post.title}</span>
        </span>
        <span className="text-muted truncate text-[13.5px] leading-[1.45]">{post.excerpt}</span>
        <span className="text-muted flex items-center gap-2 text-[12.5px]">
          <span>{meta}</span>
          <Counts comments={post.comments} likes={post.likes} />
        </span>
      </span>
      <span className="hidden min-w-0 flex-1 flex-col gap-1 lg:flex">
        <span className="flex items-center gap-2">
          <TrackBadge track={post.track} />
          <span className="text-muted truncate text-[13px] font-medium">{meta}</span>
        </span>
        <span className="truncate pt-0.5 text-[17px] leading-[1.4] font-extrabold tracking-[-0.025em]">
          {post.title}
        </span>
        <span className="text-body truncate text-[14.5px] font-medium">{post.excerpt}</span>
      </span>
      {post.photo_url && <Thumbnail url={post.photo_url} count={post.photo_count} />}
      <span className="text-muted hidden w-[92px] flex-none justify-end gap-3 text-[13px] font-semibold lg:flex">
        <Counts comments={post.comments} likes={post.likes} />
      </span>
    </Link>
  );
}

/** 글의 첫 사진. 여러 장이면 사진 수를 함께 보여준다. */
function Thumbnail({ url, count }: { url: string; count: number }) {
  return (
    <span className="bg-surface relative size-16 flex-none overflow-hidden rounded-xl lg:size-[76px]">
      {/* 올릴 때 이미 줄여 두어서 Next.js가 다시 줄이지 않는다 */}
      <Image
        src={url}
        alt=""
        fill
        unoptimized
        className="rounded-xl object-cover outline outline-1 -outline-offset-1 outline-black/10"
      />
      {count > 1 && (
        <span
          role="img"
          aria-label={`사진 ${count}장`}
          className="bg-ink/70 absolute right-1 bottom-1 rounded-md px-[5px] py-px text-[11px] font-bold text-white"
        >
          {count}
        </span>
      )}
    </span>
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
    <div className="-mx-5 flex min-h-0 flex-col gap-3 overflow-y-auto overscroll-contain px-5 lg:-mx-7 lg:px-7">
      {colleges.map((college) => (
        <div key={college} className="flex flex-col lg:grid lg:grid-cols-3 lg:gap-x-5">
          <h3 className="text-muted py-1.5 text-[13px] font-bold lg:col-span-3">{college}</h3>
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
