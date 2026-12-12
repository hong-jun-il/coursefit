import type { TrackName } from "@/types/community";
import { shortUnitName } from "@/utils/korean";

/** 화면에 보이는 글쓴이의 이름. 익명으로 썼거나 닉네임이 없으면 "익명"이다. */
export function writerName(nickname: string | null): string {
  return nickname ?? "익명";
}

export function HeartIcon({ size = 14, filled = false }: { size?: number; filled?: boolean }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="2"
      strokeLinejoin="round"
      aria-hidden="true"
      className="flex-none"
    >
      <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />
    </svg>
  );
}

export function CommentIcon({ size = 14 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinejoin="round"
      aria-hidden="true"
      className="flex-none"
    >
      <path d="M5 5h14a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-7l-4 3.5V16H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z" />
    </svg>
  );
}

export function TrackBadge({ track }: { track: TrackName }) {
  return (
    <span className="bg-primary-soft text-primary-strong max-w-[45%] flex-none truncate rounded-md px-1.5 py-0.5 text-[11.5px] font-bold">
      {shortUnitName(track.name)}
    </span>
  );
}

export function PopularBadge() {
  return (
    <span className="bg-danger flex flex-none items-center gap-[3px] rounded-md px-[7px] py-0.5 text-[11.5px] font-bold text-white">
      <svg
        width="12"
        height="12"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M4 16l5-5 4 4 7-7" />
        <path d="M15 8h5v5" />
      </svg>
      인기
    </span>
  );
}

/** 댓글 수와 좋아요 수. */
export function Counts({ comments, likes }: { comments: number; likes: number }) {
  return (
    <>
      <span className="flex items-center gap-[3px]">
        <CommentIcon />
        <span className="sr-only">댓글</span>
        {comments}
      </span>
      <span className="flex items-center gap-[3px]">
        <HeartIcon />
        <span className="sr-only">좋아요</span>
        {likes}
      </span>
    </>
  );
}
