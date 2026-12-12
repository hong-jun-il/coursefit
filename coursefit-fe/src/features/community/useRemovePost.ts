"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { errorMessage } from "@/lib/api";
import { queryKeys } from "@/lib/queryKeys";
import { toast } from "@/stores/toastStore";
import { communityApi } from "./api";

/** 내 글 지우기. */
export function useRemovePost(onDone: () => void) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: communityApi.remove,
    onSuccess: (_result, id) => {
      onDone();
      // 지운 글의 상세는 다시 받지 않는다 (없는 글이라 실패한다)
      client.invalidateQueries({
        queryKey: queryKeys.community,
        predicate: (q) => !(q.queryKey[1] === "post" && q.queryKey[2] === id),
      });
      toast("글을 삭제했어요");
    },
    onError: (e) => toast(errorMessage(e)),
  });
}

/** 글을 지우기 전에 묻는 말 (시안 6e-1). */
export function removePostBody(comments: number): string {
  return comments > 0
    ? `댓글 ${comments}개도 함께 사라지고, 되돌릴 수 없어요.`
    : "지운 글은 되돌릴 수 없어요.";
}
