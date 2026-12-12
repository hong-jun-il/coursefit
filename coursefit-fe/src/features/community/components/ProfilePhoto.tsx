"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef } from "react";
import { Avatar } from "@/components/ui";
import { BottomSheet, SheetTitle } from "@/components/ui/BottomSheet";
import { errorMessage } from "@/lib/api";
import { queryKeys } from "@/lib/queryKeys";
import { toast } from "@/stores/toastStore";
import type { CommunityMe } from "@/types/community";
import { communityApi } from "../api";
import { shrink } from "../shrink";

const TOO_BIG = 10 * 1024 * 1024;

/** 누르면 프로필 사진 시트를 여는 내 프로필 사진 (MY 맨 위, 내 글 맨 위). */
export function AvatarButton({
  size,
  src,
  onClick,
}: {
  size: number;
  src: string | null;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="프로필 사진 바꾸기"
      className="flex-none rounded-full transition-opacity duration-150 active:opacity-60"
    >
      <Avatar size={size} src={src} />
    </button>
  );
}

/** 프로필 사진 바꾸기. 앨범에서 고르면 가운데를 정사각형으로 잘라 올리고, 기본 이미지로 되돌릴 수 있다. */
export function ProfilePhotoSheet({ me, onClose }: { me: CommunityMe; onClose: () => void }) {
  const client = useQueryClient();
  const picker = useRef<HTMLInputElement>(null);
  const done = (message: string) => (next: CommunityMe) => {
    client.setQueryData(queryKeys.communityMe, next);
    // 이미 단 댓글에도 새 사진이 보이게 다시 받는다
    void client.invalidateQueries({
      queryKey: queryKeys.community,
      predicate: (q) => q.queryKey[1] !== "me" && q.queryKey[1] !== "nickname",
    });
    toast(message);
    onClose();
  };
  const upload = useMutation({
    mutationFn: async (file: File) => {
      const small = await shrink(file);
      if (small.size > TOO_BIG) throw new Error("사진은 10MB까지 올릴 수 있어요.");
      return communityApi.uploadAvatar(small);
    },
    onSuccess: done("프로필 사진을 바꿨어요"),
    onError: (error) => toast(errorMessage(error)),
  });
  const reset = useMutation({
    mutationFn: communityApi.removeAvatar,
    onSuccess: done("기본 이미지로 바꿨어요"),
    onError: (error) => toast(errorMessage(error)),
  });
  const busy = upload.isPending || reset.isPending;

  return (
    <BottomSheet
      label="프로필 사진"
      onClose={onClose}
      className="flex flex-col gap-[18px] px-6 pt-1 pb-[34px]"
    >
      <SheetTitle>프로필 사진</SheetTitle>
      <div className="flex justify-center">
        <Avatar size={84} src={me.avatar_url} />
      </div>
      <input
        ref={picker}
        type="file"
        hidden
        accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = ""; // 같은 사진을 다시 고를 수 있게 비운다
          if (file) upload.mutate(file);
        }}
      />
      <div className="flex flex-col gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => picker.current?.click()}
          className="bg-primary disabled:bg-line-strong h-14 rounded-2xl text-base font-bold text-white transition-colors duration-200"
        >
          {upload.isPending ? "올리는 중…" : "앨범에서 고르기"}
        </button>
        {me.avatar_url && (
          <button
            type="button"
            disabled={busy}
            onClick={() => reset.mutate()}
            className="bg-surface h-14 rounded-2xl text-base font-bold transition-opacity duration-150 active:opacity-60"
          >
            기본 이미지로 바꾸기
          </button>
        )}
        <button
          type="button"
          onClick={onClose}
          className="text-muted h-12 rounded-2xl text-[15px] font-semibold"
        >
          취소
        </button>
      </div>
    </BottomSheet>
  );
}
