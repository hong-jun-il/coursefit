import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "없는 화면" };

export default function NotFound() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-5 px-6 text-center">
      <h1 className="text-[19px] font-extrabold tracking-[-0.02em]">없는 화면이에요</h1>
      <Link
        href="/home"
        className="bg-primary press flex h-12 items-center rounded-[14px] px-6 text-[15px] font-bold text-white"
      >
        홈으로 가기
      </Link>
    </div>
  );
}
