"use client";

import { useQuery } from "@tanstack/react-query";
import Image from "next/image";
import Link from "next/link";
import { Avatar } from "@/components/ui/Avatar";
import { queryKeys } from "@/lib/queryKeys";
import type { PostCard } from "@/types/community";
import { cn } from "@/utils/cn";
import { shortUnitName } from "@/utils/korean";
import { communityApi } from "../api";
import { HeartIcon } from "./parts";

/**
 * 데스크톱 커뮤니티의 오른쪽 칸 (시안 8g, 8g-2): 내 닉네임과 내 글·글쓰기, 그 아래에 인기글.
 * 글 목록과 글 상세가 함께 쓴다. 글을 읽다가도 다른 인기글로 바로 넘어갈 수 있다.
 */
export function CommunityAside({ popular, onWrite }: { popular: PostCard[]; onWrite: () => void }) {
  const me = useQuery({ queryKey: queryKeys.communityMe, queryFn: communityApi.me });
  const write = onWrite;
  return (
    <aside className="sticky top-6 hidden flex-col gap-4 lg:flex">
      <section aria-label="내 정보" className="flex flex-col rounded-[20px] bg-white p-5">
        <div className="flex min-h-11 items-center gap-3">
          {me.data && (
            <>
              <Avatar src={me.data.avatar_url} size={44} />
              <span className="flex min-w-0 flex-col gap-px">
                <span className="truncate text-base font-extrabold">{me.data.nickname}</span>
                <span className="text-muted text-[13.5px] font-medium">{me.data.author}</span>
              </span>
            </>
          )}
          <Link
            href="/community/mine"
            className="press bg-surface ml-auto flex h-[38px] flex-none items-center rounded-xl px-4 text-sm font-bold"
          >
            내 글
          </Link>
        </div>
        <button
          type="button"
          onClick={write}
          className="press bg-primary mt-4 h-12 rounded-xl text-[15px] font-bold text-white"
        >
          + 글쓰기
        </button>
      </section>
      {popular.length > 0 && (
        <section aria-label="인기글" className="overflow-hidden rounded-[20px] bg-white">
          <div className="bg-road-sky relative h-[84px] overflow-hidden">
            <Image
              src="/sangsangbugi.png"
              alt=""
              width={226}
              height={320}
              sizes="80px"
              className="absolute top-3 right-5 h-28 w-auto"
            />
            <h2 className="text-primary-deep absolute top-5 left-5 text-[19px] font-extrabold tracking-[-0.03em]">
              인기글
            </h2>
          </div>
          <ol className="flex flex-col px-5 pt-1 pb-2">
            {popular.map((post, i) => (
              <li key={post.id} className={cn(i > 0 && "border-surface-2 border-t")}>
                <Link
                  href={`/community/${post.id}`}
                  className="hover:bg-surface/70 -mx-2.5 flex gap-[13px] rounded-xl px-2.5 py-3.5 transition-[opacity,background-color] duration-200 active:opacity-60"
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "flex size-7 flex-none items-center justify-center rounded-[9px] text-[15px] font-extrabold tabular-nums",
                      i === 0
                        ? "bg-primary text-white"
                        : i < 3
                          ? "bg-primary-soft text-primary-strong"
                          : "bg-surface text-muted",
                    )}
                  >
                    {i + 1}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-[5px] pt-0.5">
                    <span className="text-[15px] leading-[1.4] font-bold tracking-[-0.02em] break-keep">
                      {post.title}
                    </span>
                    <span className="text-muted flex items-center gap-2.5 text-[13px]">
                      <span className="min-w-0 flex-1 truncate font-medium">
                        {shortUnitName(post.track.name)}
                      </span>
                      <span className="flex flex-none items-center gap-[3px] font-semibold">
                        <HeartIcon size={13} />
                        <span className="sr-only">좋아요</span>
                        {post.likes}
                      </span>
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </section>
      )}
    </aside>
  );
}
