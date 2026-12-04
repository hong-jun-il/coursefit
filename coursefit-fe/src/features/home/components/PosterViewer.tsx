"use client";

import { motion } from "motion/react";
import Image from "next/image";
import { useEffect, useRef } from "react";

/**
 * 6i 포스터 전체 보기: 상세 화면 위에 겹쳐서 연다.
 * 이미지는 학교 서버에 있는 것을 Next.js가 줄여서 보여준다. 저장도 그 줄인 이미지를 받는다.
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
  const closeButton = useRef<HTMLButtonElement>(null);

  // 열리면 닫기 버튼으로 초점을 옮기고, Esc로 닫는다. 뒤 화면은 스크롤되지 않게 한다.
  useEffect(() => {
    closeButton.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label={`${title} 포스터`}
      className="bg-ink fixed inset-0 z-30 flex justify-center"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
    >
      <div className="flex w-full max-w-[430px] flex-col">
        <div className="flex h-14 flex-none items-center justify-between gap-3 pr-2 pl-5">
          <h2 className="truncate text-[15px] font-bold text-white">{title}</h2>
          <button
            ref={closeButton}
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="flex size-11 flex-none items-center justify-center text-[22px] text-white"
          >
            ✕
          </button>
        </div>
        <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto">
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
        <div className="flex flex-none flex-col items-center gap-3 px-5 pt-3 pb-[30px]">
          <p className="text-[13px] text-white">두 손가락으로 벌리면 크게 볼 수 있어요</p>
          <a
            href={`/_next/image?url=${encodeURIComponent(src)}&w=1200&q=75`}
            download="poster"
            className="text-ink flex h-[52px] w-full items-center justify-center rounded-[14px] bg-white text-[15.5px] font-bold"
          >
            이미지 저장
          </a>
        </div>
      </div>
    </motion.div>
  );
}
