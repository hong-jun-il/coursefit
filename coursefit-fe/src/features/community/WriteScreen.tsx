"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { SubHeader } from "@/components/layout/SubHeader";
import { Spinner } from "@/components/ui";
import { useRequireStudent } from "@/hooks/useRequireStudent";
import { errorMessage } from "@/lib/api";
import { queryKeys } from "@/lib/queryKeys";
import { toast } from "@/stores/toastStore";
import { communityApi } from "./api";
import { PostForm } from "./components/PostForm";

/** 6c 글쓰기. */
export function WriteScreen() {
  const studentId = useRequireStudent();
  const router = useRouter();
  const client = useQueryClient();
  // 등록하고 나면 이 화면이 숨겨진 채 남으므로, 다시 들어왔을 때 빈 입력칸이 나오게 한다
  const [round, setRound] = useState(0);
  const { data } = useQuery({
    queryKey: queryKeys.communityTracks,
    queryFn: communityApi.tracks,
    enabled: Boolean(studentId),
  });
  const write = useMutation({
    mutationFn: communityApi.write,
    onSuccess: ({ id }) => {
      client.invalidateQueries({ queryKey: queryKeys.community });
      setRound((n) => n + 1);
      router.replace(`/community/${id}`);
    },
    onError: (e) => toast(errorMessage(e)),
  });
  const noTrack = data?.mine.length === 0;
  useEffect(() => {
    if (noTrack) router.replace("/community");
  }, [noTrack, router]);
  if (!data || noTrack) return <Spinner />;
  return (
    <div data-wide className="flex flex-1 flex-col lg:px-7 lg:pt-6 lg:pb-7">
      <div className="contents lg:hidden">
        <SubHeader title="글쓰기" backHref="/community" />
      </div>
      <PostForm
        head={{ title: "글쓰기", backHref: "/community", backLabel: "커뮤니티" }}
        key={`${studentId}-${round}`}
        tracks={data.mine}
        pending={write.isPending}
        onSubmit={write.mutate}
      />
    </div>
  );
}
