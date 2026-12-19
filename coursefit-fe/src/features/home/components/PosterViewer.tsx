"use client";

import { motion } from "motion/react";
import Image from "next/image";
import { CloseIcon } from "@/components/ui/icons";
import { useSheet } from "@/hooks/useSheet";

/**
 * 6i 포스터 전체 보기: 상세 화면 위에 겹쳐서 연다.
 * 이미지는 학교 서버에 있는 것을 Next.js가 줄여서 보여준다. 저장도 그 줄인 이미지를 받는다.
 * 데스크톱에서는 휴대폰 폭에 가두지 않고 화면 높이에 맞춰 크게 보여준다.
 */
export function PosterViewer({
  src,
  title,
  onClose,
}: {
  src: string;
  title: string;
  onClose: () => void;
}) {
  const dialog = useSheet(onClose);

  return (
    <motion.div
      ref={dialog}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={`${title} 포스터`}
      className="bg-ink fixed inset-0 z-30 flex justify-center outline-none"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.15, ease: "easeOut" } }}
      transition={{ duration: 0.2 }}
    >
      <div className="flex w-full max-w-[430px] flex-col lg:max-w-[960px]">
        <div className="flex h-14 flex-none items-center justify-between gap-3 pr-2 pl-5">
          <h2 className="truncate text-[15px] font-bold text-white">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="flex size-11 flex-none items-center justify-center text-white"
          >
            <CloseIcon size={20} />
          </button>
        </div>
        <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto overscroll-contain">
          <Image
            src={src}
            alt={`${title} 포스터 전체`}
            width={0}
            height={0}
            // 벌려서 크게 볼 수 있도록 화면 폭보다 큰 이미지를 받는다
            sizes="1200px"
            className="h-auto max-h-full w-full object-contain"
          />
        </div>
        <div className="flex flex-none flex-col items-center gap-3 px-5 pt-3 pb-[30px] lg:pb-8">
          <a
            href={`/_next/image?url=${encodeURIComponent(src)}&w=1200&q=75`}
            download="poster"
            className="press text-ink flex h-[52px] w-full items-center justify-center rounded-[14px] bg-white text-[15.5px] font-bold lg:w-[240px]"
          >
            이미지 저장
          </a>
        </div>
      </div>
    </motion.div>
  );
}
