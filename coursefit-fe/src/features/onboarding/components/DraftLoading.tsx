"use client";

import { motion } from "motion/react";
import Image from "next/image";
import { useRouter } from "next/navigation";

/** 1a-6 로드맵 만드는 중: 초안을 받는 동안 상상부기가 돈다. 취소하면 앞 단계로 돌아간다. */
export function DraftLoading() {
  const router = useRouter();
  return (
    <div className="flex flex-1 flex-col">
      <div
        role="status"
        className="flex flex-1 flex-col items-center justify-center gap-2.5 px-8 pb-10 text-center"
      >
        <div className="flex size-[156px] items-center justify-center">
          <motion.div
            animate={{ rotate: 360 }}
            transition={{ duration: 1.6, ease: "linear", repeat: Infinity }}
          >
            <Image src="/sangsangbugi.png" alt="" width={85} height={120} priority />
          </motion.div>
        </div>
        <h1 className="mt-[18px] text-[22px] leading-[1.35] font-extrabold tracking-[-0.03em] whitespace-pre-line">
          {"로드맵 초안을\n만들고 있어요"}
        </h1>
      </div>
      <div className="flex justify-center px-6 pb-[34px]">
        <button
          type="button"
          onClick={() => router.back()}
          className="text-muted flex min-h-11 items-center text-sm underline transition-opacity duration-150 active:opacity-60"
        >
          취소
        </button>
      </div>
    </div>
  );
}
