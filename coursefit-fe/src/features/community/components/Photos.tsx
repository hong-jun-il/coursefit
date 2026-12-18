"use client";

import { AnimatePresence, motion } from "motion/react";
import Image from "next/image";
import { useState } from "react";
import { CloseIcon } from "@/components/ui/icons";
import { useSheet } from "@/hooks/useSheet";
import type { Photo } from "@/types/community";
import { cn } from "@/utils/cn";

/** 6d 글의 사진. 옆으로 넘겨 보고, 누르면 크게 열린다. */
export function Photos({ photos }: { photos: Photo[] }) {
  const [at, setAt] = useState(0);
  const [opened, setOpened] = useState<number | null>(null);
  return (
    <div className="pt-3.5">
      <div
        onScroll={(e) =>
          setAt(Math.min(photos.length - 1, Math.round(e.currentTarget.scrollLeft / 268)))
        }
        className="flex snap-x scroll-px-6 [scrollbar-width:none] gap-2 overflow-x-auto px-6 lg:scroll-px-0 lg:px-0"
      >
        {photos.map((photo, i) => (
          <button
            key={photo.id}
            type="button"
            onClick={() => setOpened(i)}
            aria-label={`사진 ${i + 1} 크게 보기`}
            className="bg-surface relative h-[195px] w-[260px] flex-none snap-start overflow-hidden rounded-[14px]"
          >
            {/* 올릴 때 이미 줄여 두어서 Next.js가 다시 줄이지 않는다 */}
            <Image
              src={photo.url}
              alt=""
              fill
              unoptimized
              className="rounded-[14px] object-cover outline outline-1 -outline-offset-1 outline-black/10"
            />
          </button>
        ))}
      </div>
      {photos.length > 1 && (
        <div aria-hidden="true" className="flex justify-center gap-[5px] pt-2">
          {photos.map((photo, i) => (
            <span
              key={photo.id}
              className={cn("size-1.5 rounded-full", i === at ? "bg-ink" : "bg-line-strong")}
            />
          ))}
        </div>
      )}
      <AnimatePresence>
        {opened !== null && (
          <Viewer photos={photos} start={opened} onClose={() => setOpened(null)} />
        )}
      </AnimatePresence>
    </div>
  );
}

function Viewer({
  photos,
  start,
  onClose,
}: {
  photos: Photo[];
  start: number;
  onClose: () => void;
}) {
  const dialog = useSheet(onClose);
  return (
    <motion.div
      ref={dialog}
      role="dialog"
      aria-modal="true"
      aria-label="사진 크게 보기"
      tabIndex={-1}
      className="bg-ink fixed inset-0 z-40 flex flex-col outline-none"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.15, ease: "easeOut" } }}
      transition={{ duration: 0.2 }}
    >
      <div className="flex h-14 flex-none justify-end pr-2">
        <button
          type="button"
          onClick={onClose}
          aria-label="닫기"
          className="flex size-14 items-center justify-center text-white"
        >
          <CloseIcon size={20} />
        </button>
      </div>
      <div
        // 누른 사진부터 보이게 한다
        ref={(node) => {
          if (node) node.scrollLeft = node.clientWidth * start;
        }}
        className="flex min-h-0 flex-1 snap-x snap-mandatory overflow-x-auto pb-8"
      >
        {photos.map((photo, i) => (
          <div key={photo.id} className="relative h-full w-full flex-none snap-center">
            <Image
              src={photo.url}
              alt={`사진 ${i + 1}`}
              fill
              unoptimized
              className="object-contain"
            />
          </div>
        ))}
      </div>
    </motion.div>
  );
}
