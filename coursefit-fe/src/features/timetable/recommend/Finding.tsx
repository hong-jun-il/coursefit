"use client";

import { motion } from "motion/react";
import Image from "next/image";

/** 시간표 추천 계산 중 (시안 8f-1): 도는 고리 안에 상상부기를 둔다. 휴대폰에서도 같은 모양이다. */
export function Finding({ onCancel }: { onCancel: () => void }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-[22px] px-8 py-16 text-center lg:min-h-[620px] lg:flex-none lg:rounded-[20px] lg:bg-white">
      <div className="relative size-[132px]">
        <motion.svg
          width={132}
          height={132}
          viewBox="0 0 132 132"
          aria-hidden="true"
          className="absolute inset-0"
          animate={{ rotate: 360 }}
          transition={{ duration: 1.1, ease: "linear", repeat: Infinity }}
        >
          <circle
            cx="66"
            cy="66"
            r="60"
            fill="none"
            strokeWidth="8"
            className="stroke-primary-soft"
          />
          <path
            d="M66 6a60 60 0 0 1 60 60"
            fill="none"
            strokeWidth="8"
            strokeLinecap="round"
            className="stroke-primary"
          />
        </motion.svg>
        <Image
          src="/sangsang-bugi-avatar.png"
          alt=""
          width={88}
          height={88}
          priority
          className="absolute top-[22px] left-[22px] size-[88px] rounded-full object-cover"
        />
      </div>
      <h1 role="status" className="text-[22px] font-extrabold tracking-[-0.03em] lg:text-2xl">
        가능한 시간표를 찾고 있어요
      </h1>
      <button
        type="button"
        onClick={onCancel}
        className="press bg-surface h-12 rounded-[14px] px-[22px] text-[15px] font-bold"
      >
        취소
      </button>
    </div>
  );
}
