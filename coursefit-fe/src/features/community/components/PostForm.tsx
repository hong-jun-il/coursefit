"use client";

import Image from "next/image";
import { useId, useRef, useState } from "react";
import { BottomBar } from "@/components/layout/BottomBar";
import { Avatar, FilterChips } from "@/components/ui";
import { CloseIcon } from "@/components/ui/icons";
import { ApiError, errorMessage } from "@/lib/api";
import { toast } from "@/stores/toastStore";
import type { Photo, PostInput, TrackName } from "@/types/community";
import { cn } from "@/utils/cn";
import { shortUnitName } from "@/utils/korean";
import { communityApi } from "../api";
import { shrink } from "../shrink";
import { useCommunityMe } from "./Nickname";

const PHOTOS_MAX = 5;
const TOO_BIG = 10 * 1024 * 1024;

/** 사진 한 칸. 올리는 중에는 photo가 없다. */
type Slot = { key: string; photo: Photo | null };

const FIELD =
  "bg-surface focus:border-primary rounded-[14px] border-2 border-transparent px-4 outline-none transition-colors duration-200 focus:bg-white";

/**
 * 6c 글쓰기와 글 고치기의 입력칸.
 * 맨 위에 지금 닉네임이 보이고, 익명으로 쓰기를 켜면 그 자리가 "익명"으로 바뀐다 (6c, 6c-3).
 */
export function PostForm({
  tracks,
  initial,
  pending,
  onSubmit,
}: {
  tracks: TrackName[];
  initial?: { track_id: string; title: string; body: string; photos: Photo[]; anonymous: boolean };
  pending: boolean;
  onSubmit: (input: PostInput) => void;
}) {
  const titleId = useId();
  const bodyId = useId();
  const picker = useRef<HTMLInputElement>(null);
  const [trackId, setTrackId] = useState(initial?.track_id ?? tracks[0]?.id ?? "");
  const [title, setTitle] = useState(initial?.title ?? "");
  const [body, setBody] = useState(initial?.body ?? "");
  const [slots, setSlots] = useState<Slot[]>(() =>
    (initial?.photos ?? []).map((photo) => ({ key: photo.id, photo })),
  );
  const [anonymous, setAnonymous] = useState(initial?.anonymous ?? false);
  const me = useCommunityMe();
  const uploading = slots.some((slot) => slot.photo === null);
  const ready = trackId !== "" && title.trim() !== "" && body.trim() !== "" && !uploading;

  async function upload(key: string, file: File) {
    try {
      const small = await shrink(file);
      if (small.size > TOO_BIG) throw new ApiError(413, "사진은 한 장에 10MB까지 올릴 수 있어요.");
      const photo = await communityApi.uploadPhoto(small);
      setSlots((prev) => prev.map((slot) => (slot.key === key ? { key, photo } : slot)));
    } catch (error) {
      setSlots((prev) => prev.filter((slot) => slot.key !== key));
      toast(errorMessage(error));
    }
  }

  function add(files: File[]) {
    const room = PHOTOS_MAX - slots.length;
    if (files.length > room) toast(`사진은 ${PHOTOS_MAX}장까지 올릴 수 있어요.`);
    const added = files.slice(0, room).map((file) => ({ key: newKey(), file }));
    setSlots((prev) => [...prev, ...added.map(({ key }) => ({ key, photo: null }))]);
    // 한 장씩 차례로 올린다. 휴대폰에서 큰 사진 여러 장을 한꺼번에 펼치면 멈출 수 있다
    void added.reduce(
      (before, { key, file }) => before.then(() => upload(key, file)),
      Promise.resolve(),
    );
  }

  function drop(slot: Slot) {
    setSlots((prev) => prev.filter((s) => s.key !== slot.key));
    // 이미 글에 붙어 있던 사진은 글을 고칠 때 서버가 지운다
    const attached = initial?.photos.some((p) => p.id === slot.photo?.id);
    if (slot.photo && !attached) void communityApi.removePhoto(slot.photo.id).catch(() => {});
  }

  return (
    <form
      className="flex flex-1 flex-col"
      onSubmit={(e) => {
        e.preventDefault();
        if (!ready || pending) return;
        const photo_ids = slots.flatMap((slot) => (slot.photo ? [slot.photo.id] : []));
        onSubmit({
          track_id: trackId,
          title: title.trim(),
          body: body.trim(),
          photo_ids,
          anonymous,
        });
      }}
    >
      <div className="flex flex-col gap-[18px] px-6 pt-2.5">
        <div className="bg-primary-faint flex items-center gap-2.5 rounded-2xl py-3 pr-3 pl-3.5">
          <Avatar size={36} src={anonymous ? null : (me.data?.avatar_url ?? null)} />
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="truncate text-[15px] font-bold">
              {anonymous ? "익명" : (me.data?.nickname ?? "")}
            </span>
            <span className="text-muted text-[12.5px]">{me.data?.author}</span>
          </span>
          <AnonymousSwitch on={anonymous} onChange={setAnonymous} />
        </div>
        <div className="flex flex-col gap-2">
          <span className="text-muted text-sm font-semibold">트랙</span>
          <FilterChips
            label="트랙"
            wrap
            options={tracks.map((t) => ({ id: t.id, label: shortUnitName(t.name) }))}
            value={trackId}
            onChange={setTrackId}
          />
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor={titleId} className="text-muted text-sm font-semibold">
            제목
          </label>
          <input
            id={titleId}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={60}
            className={`${FIELD} h-[52px] text-base font-semibold`}
          />
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor={bodyId} className="text-muted text-sm font-semibold">
            내용
          </label>
          <textarea
            id={bodyId}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            maxLength={5000}
            className={`${FIELD} field-sizing-content max-h-[320px] min-h-[120px] resize-none py-3.5 text-base leading-[1.6]`}
          />
        </div>
      </div>
      <div className="flex flex-col gap-2 px-6 pt-[18px] pb-6">
        <span className="text-muted text-sm font-semibold">
          사진{" "}
          <span className="font-medium">
            {slots.length} / {PHOTOS_MAX}
          </span>
        </span>
        <div className="flex flex-wrap gap-2.5">
          {slots.length < PHOTOS_MAX && (
            <button
              type="button"
              onClick={() => picker.current?.click()}
              className="border-line-dash text-primary-strong press flex size-[76px] flex-col items-center justify-center gap-1 rounded-xl border-[1.5px] border-dashed text-xs font-bold"
            >
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <rect x="3.5" y="5" width="17" height="14" rx="2.5" />
                <circle cx="9" cy="10" r="1.6" />
                <path d="M4.5 17l4.5-4.5 3.5 3.5 2.5-2.5 4.5 4.5" />
              </svg>
              추가
            </button>
          )}
          <input
            ref={picker}
            type="file"
            multiple
            hidden
            accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif"
            onChange={(e) => {
              add([...(e.target.files ?? [])]);
              e.target.value = ""; // 같은 사진을 다시 고를 수 있게 비운다
            }}
          />
          {slots.map((slot, i) => (
            <div key={slot.key} className="relative size-[76px]">
              {slot.photo ? (
                <Image
                  src={slot.photo.url}
                  alt={`사진 ${i + 1}`}
                  fill
                  unoptimized
                  className="rounded-xl object-cover outline outline-1 -outline-offset-1 outline-black/10"
                />
              ) : (
                <span
                  role="status"
                  aria-label={`사진 ${i + 1} 올리는 중`}
                  className="bg-track block size-full animate-pulse rounded-xl"
                />
              )}
              {slot.photo && (
                <button
                  type="button"
                  onClick={() => drop(slot)}
                  aria-label={`사진 ${i + 1} 빼기`}
                  className="bg-ink absolute -top-1.5 -right-1.5 flex size-6 items-center justify-center rounded-full text-white"
                >
                  <CloseIcon size={12} />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
      <BottomBar>
        <button
          type="submit"
          disabled={!ready || pending}
          className="press bg-primary disabled:bg-line-strong h-14 w-full rounded-2xl text-[16.5px] font-bold text-white"
        >
          {initial ? "수정" : "등록"}
        </button>
      </BottomBar>
    </form>
  );
}

/** 6c 맨 위 카드의 "익명으로 쓰기". 글마다 따로 정하고, 새 글은 꺼진 채로 시작한다. */
function AnonymousSwitch({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className="flex min-h-11 flex-none items-center gap-2.5"
    >
      <span className="text-muted text-sm font-semibold">익명으로 쓰기</span>
      <span
        aria-hidden="true"
        className={cn(
          "flex h-7 w-12 flex-none items-center rounded-full px-[3px] transition-colors duration-200",
          on ? "bg-primary" : "bg-switch-off",
        )}
      >
        <span
          className={cn(
            "size-[22px] rounded-full bg-white transition-transform duration-200",
            on && "translate-x-5",
          )}
        />
      </span>
    </button>
  );
}

let count = 0;
function newKey(): string {
  count += 1;
  return `new-${count}`;
}
