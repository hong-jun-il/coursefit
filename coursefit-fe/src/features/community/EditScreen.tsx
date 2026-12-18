"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams, useRouter } from "next/navigation";
import { useEffect } from "react";
import { SubHeader } from "@/components/layout/SubHeader";
import { Spinner } from "@/components/ui";
import { LoadError } from "@/components/ui/LoadError";
import { useRequireStudent } from "@/hooks/useRequireStudent";
import { useVisit } from "@/hooks/useVisit";
import { errorMessage } from "@/lib/api";
import { queryKeys } from "@/lib/queryKeys";
import { toast } from "@/stores/toastStore";
import type { PostInput } from "@/types/community";
import { communityApi } from "./api";
import { PostForm } from "./components/PostForm";

/** 내 글 고치기. 글쓰기(6c)와 같은 입력칸을 쓴다. */
export function EditScreen() {
  const studentId = useRequireStudent();
  const id = Number(useParams<{ id: string }>().id);
  const router = useRouter();
  const visit = useVisit();
  const client = useQueryClient();
  const enabled = Boolean(studentId) && Number.isInteger(id);
  const tracks = useQuery({
    queryKey: queryKeys.communityTracks,
    queryFn: communityApi.tracks,
    enabled,
  });
  const post = useQuery({
    queryKey: queryKeys.communityPost(id),
    queryFn: () => communityApi.post(id),
    enabled,
  });
  const edit = useMutation({
    mutationFn: (input: PostInput) => communityApi.edit(id, input),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: queryKeys.community });
      router.replace(`/community/${id}`);
    },
    onError: (e) => toast(errorMessage(e)),
  });
  const notMine = post.data?.mine === false;
  useEffect(() => {
    if (notMine) router.replace(`/community/${id}`);
  }, [notMine, id, router]);
  const error = post.error ?? tracks.error;
  if (error && !post.data) {
    return (
      <div className="flex flex-1 flex-col">
        <SubHeader title="글 수정" backHref="/community" />
        <div className="px-5 pt-6">
          <LoadError error={error} />
        </div>
      </div>
    );
  }
  if (!post.data || !tracks.data || notMine) return <Spinner />;
  const { track, title, body, photos, anonymous } = post.data;
  // 트랙을 바꾸기 전에 쓴 글이면 그 트랙도 고를 수 있게 둔다
  const choices = tracks.data.mine.some((t) => t.id === track.id)
    ? tracks.data.mine
    : [...tracks.data.mine, track];
  return (
    <div data-wide className="flex flex-1 flex-col lg:px-7 lg:pt-6 lg:pb-7">
      <div className="contents lg:hidden">
        <SubHeader title="글 수정" backHref={`/community/${id}`} />
      </div>
      <PostForm
        head={{ title: "글 수정", backHref: `/community/${id}`, backLabel: "글" }}
        // 고치고 나서 다시 열면 바뀐 내용으로 시작한다
        key={`${visit}-${id}-${title}-${body}-${anonymous}-${photos.map((p) => p.id).join()}`}
        tracks={choices}
        initial={{ track_id: track.id, title, body, photos, anonymous }}
        pending={edit.isPending}
        onSubmit={edit.mutate}
      />
    </div>
  );
}
